import { Request, Response } from "express";
import bcrypt from "bcryptjs";
import jwt from "jsonwebtoken";
import { User, Shed } from "../models";
import { config } from "../config";
import { AuthRequest } from "../middleware/auth";
import { logAuditEvent } from "../services/auditService";
import { NeonUserRepository } from "../config/postgres";
import {
  addSession,
  rotateSession,
  removeSession,
} from "../services/refreshSessions";
import { ensureWorkerLabourRecords } from "../services/labourSync";

const refreshExpiryMs = () =>
  Date.now() + Number(config.jwtRefreshExpiresIn) * 1000;

export class AuthController {
  static async login(req: Request, res: Response): Promise<void> {
    try {
      const { username, password } = req.body;
      const cleanUsername = (username || "").toLowerCase().trim();

      // 1. Check Neon PostgreSQL first
      const neonUser = await NeonUserRepository.findByUsername(cleanUsername);
      if (neonUser) {
        if (!neonUser.isActive) {
          res.status(403).json({
            success: false,
            error: "Account is deactivated. Contact farm admin.",
          });
          return;
        }

        const isMatch = await bcrypt.compare(password, neonUser.passwordHash);
        if (!isMatch) {
          res
            .status(401)
            .json({ success: false, error: "Invalid username or password" });
          return;
        }

        const accessToken = jwt.sign(
          { userId: neonUser.id, role: neonUser.role, username: neonUser.username },
          config.jwtSecret,
          { expiresIn: config.jwtAccessExpiresIn as any }
        );

        const refreshToken = jwt.sign(
          { userId: neonUser.id, nonce: Date.now() + Math.random() },
          config.jwtRefreshSecret,
          { expiresIn: config.jwtRefreshExpiresIn as any }
        );

        await NeonUserRepository.updateRefreshToken(
          neonUser.id,
          addSession(neonUser.refreshToken, refreshToken, refreshExpiryMs()),
        );

        res.json({
          success: true,
          data: {
            accessToken,
            refreshToken,
            user: {
              id: neonUser.id,
              username: neonUser.username,
              name: neonUser.name,
              phone: neonUser.phone,
              role: neonUser.role,
              assignedShedId: neonUser.assignedShedId,
              shed: null,
            },
          },
        });
        return;
      }

      // 2. NeonModel query
      const user = await User.findOne({ username: cleanUsername });
      if (!user) {
        res
          .status(401)
          .json({ success: false, error: "Invalid username or password" });
        return;
      }

      if (!user.isActive) {
        res.status(403).json({
          success: false,
          error: "Account is deactivated. Contact farm admin.",
        });
        return;
      }

      const isMatch = await bcrypt.compare(password, user.passwordHash);
      if (!isMatch) {
        res
          .status(401)
          .json({ success: false, error: "Invalid username or password" });
        return;
      }

      const accessToken = jwt.sign(
        { userId: user._id, role: user.role, username: user.username },
        config.jwtSecret,
        { expiresIn: config.jwtAccessExpiresIn as any }
      );

      const refreshToken = jwt.sign(
        { userId: user._id, nonce: Date.now() + Math.random() },
        config.jwtRefreshSecret,
        { expiresIn: config.jwtRefreshExpiresIn as any }
      );

      user.refreshToken = addSession(user.refreshToken, refreshToken, refreshExpiryMs());
      await user.save();

      let shedInfo = null;
      if (user.assignedShedId) {
        const shed = await Shed.findById(user.assignedShedId);
        if (shed) {
          shedInfo = {
            id: shed._id,
            name: shed.name,
            shedNumber: shed.shedNumber,
            currentBatchId: shed.currentBatchId,
          };
        }
      }

      res.json({
        success: true,
        data: {
          accessToken,
          refreshToken,
          user: {
            id: user._id,
            username: user.username,
            name: user.name,
            phone: user.phone,
            role: user.role,
            assignedShedId: user.assignedShedId,
            shed: shedInfo,
          },
        },
      });
    } catch (err: any) {
      res
        .status(500)
        .json({ success: false, error: err.message || "Login failed" });
    }
  }

  static async refresh(req: Request, res: Response): Promise<void> {
    try {
      const { refreshToken } = req.body;
      if (!refreshToken) {
        res
          .status(400)
          .json({ success: false, error: "Refresh token required" });
        return;
      }

      const decoded = jwt.verify(refreshToken, config.jwtRefreshSecret) as {
        userId: string;
      };

      // 1. Check Neon PostgreSQL
      const neonUser = await NeonUserRepository.findById(decoded.userId);
      if (neonUser) {
        if (!neonUser.isActive) {
          res
            .status(401)
            .json({ success: false, error: "Invalid or revoked refresh token" });
          return;
        }

        const newAccessToken = jwt.sign(
          { userId: neonUser.id, role: neonUser.role, username: neonUser.username },
          config.jwtSecret,
          { expiresIn: config.jwtAccessExpiresIn as any }
        );

        const newRefreshToken = jwt.sign(
          { userId: neonUser.id, nonce: Date.now() + Math.random() },
          config.jwtRefreshSecret,
          { expiresIn: config.jwtRefreshExpiresIn as any }
        );

        const rotated = rotateSession(
          neonUser.refreshToken,
          refreshToken,
          newRefreshToken,
          refreshExpiryMs(),
        );
        if (!rotated) {
          res
            .status(401)
            .json({ success: false, error: "Invalid or revoked refresh token" });
          return;
        }
        await NeonUserRepository.updateRefreshToken(neonUser.id, rotated);

        res.json({
          success: true,
          data: {
            accessToken: newAccessToken,
            refreshToken: newRefreshToken,
          },
        });
        return;
      }

      // 2. NeonModel query
      const user = await User.findById(decoded.userId);
      if (!user || !user.isActive) {
        res
          .status(401)
          .json({ success: false, error: "Invalid or revoked refresh token" });
        return;
      }

      const newAccessToken = jwt.sign(
        { userId: user._id, role: user.role, username: user.username },
        config.jwtSecret,
        { expiresIn: config.jwtAccessExpiresIn as any }
      );

      const newRefreshToken = jwt.sign(
        { userId: user._id, nonce: Date.now() + Math.random() },
        config.jwtRefreshSecret,
        { expiresIn: config.jwtRefreshExpiresIn as any }
      );

      const rotatedFallback = rotateSession(
        user.refreshToken,
        refreshToken,
        newRefreshToken,
        refreshExpiryMs(),
      );
      if (!rotatedFallback) {
        res
          .status(401)
          .json({ success: false, error: "Invalid or revoked refresh token" });
        return;
      }
      user.refreshToken = rotatedFallback;
      await user.save();

      res.json({
        success: true,
        data: {
          accessToken: newAccessToken,
          refreshToken: newRefreshToken,
        },
      });
    } catch (err: any) {
      res.status(401).json({ success: false, error: "Invalid refresh token" });
    }
  }

  static async logout(req: AuthRequest, res: Response): Promise<void> {
    try {
      if (req.user) {
        const id = req.user.id || req.user._id;
        const presented = (req.body && req.body.refreshToken) || null;
        if (id) {
          const neonUser = await NeonUserRepository.findById(id.toString());
          if (neonUser) {
            await NeonUserRepository.updateRefreshToken(
              id.toString(),
              // No token supplied (old client): revoke all sessions.
              presented ? removeSession(neonUser.refreshToken, presented) : null,
            );
          }
        }
        if (req.user.save) {
          req.user.refreshToken = presented
            ? removeSession(req.user.refreshToken, presented)
            : null;
          await req.user.save();
        }
      }
      res.json({ success: true, message: "Logged out successfully" });
    } catch (err: any) {
      res
        .status(500)
        .json({ success: false, error: err.message || "Logout failed" });
    }
  }

  static async me(req: AuthRequest, res: Response): Promise<void> {
    try {
      if (!req.user) {
        res.status(401).json({ success: false, error: "Unauthenticated" });
        return;
      }

      let shedInfo = null;
      if (req.user.assignedShedId) {
        try {
          const shed = await Shed.findById(req.user.assignedShedId);
          if (shed) {
            shedInfo = {
              id: shed._id,
              name: shed.name,
              shedNumber: shed.shedNumber,
              currentBatchId: shed.currentBatchId,
            };
          }
        } catch (e) {}
      }

      res.json({
        success: true,
        data: {
          id: req.user.id || req.user._id,
          username: req.user.username,
          name: req.user.name,
          phone: req.user.phone,
          role: req.user.role,
          assignedShedId: req.user.assignedShedId,
          shed: shedInfo,
        },
      });
    } catch (err: any) {
      res.status(500).json({ success: false, error: err.message });
    }
  }

  static async createUser(req: AuthRequest, res: Response): Promise<void> {
    try {
      const { username, password, name, phone, role, assignedShedId } = req.body;
      const cleanUsername = (username || "").toLowerCase().trim();

      // Check Neon PostgreSQL first
      const neonExisting = await NeonUserRepository.findByUsername(cleanUsername);
      if (neonExisting) {
        res.status(409).json({ success: false, error: "Username already exists" });
        return;
      }

      const passwordHash = await bcrypt.hash(password, 10);

      // Create in Neon Postgres
      const createdUser = await NeonUserRepository.create({
        username: cleanUsername,
        passwordHash,
        name,
        phone,
        role: role || "worker",
        assignedShedId: assignedShedId || null,
      });

      if ((createdUser.role || role || "worker") === "worker") {
        try {
          await ensureWorkerLabourRecords();
        } catch (syncErr) {
          console.warn("[Labour] worker sync skipped:", syncErr);
        }
      }

      res.status(201).json({
        success: true,
        data: {
          id: createdUser.id,
          username: createdUser.username,
          name: createdUser.name,
          phone: createdUser.phone,
          role: createdUser.role,
          assignedShedId: createdUser.assignedShedId,
        },
      });
    } catch (err: any) {
      res.status(500).json({
        success: false,
        error: err.message || "Failed to create user",
      });
    }
  }

  static async resetPassword(req: AuthRequest, res: Response): Promise<void> {
    try {
      const { userId, newPassword } = req.body;
      const passwordHash = await bcrypt.hash(newPassword, 10);

      // 1. Check Neon PostgreSQL
      const neonUser = await NeonUserRepository.findById(userId);
      if (neonUser) {
        await NeonUserRepository.updatePassword(userId, passwordHash);
        res.json({
          success: true,
          message: `Password for ${neonUser.username} successfully updated`,
        });
        return;
      }

      // 2. NeonModel fallback
      const targetUser = await User.findById(userId);
      if (targetUser) {
        targetUser.passwordHash = passwordHash;
        targetUser.refreshToken = null;
        await targetUser.save();

        res.json({
          success: true,
          message: `Password for ${targetUser.username} successfully updated`,
        });
        return;
      }

      res.status(404).json({ success: false, error: "User not found" });
    } catch (err: any) {
      res.status(500).json({ success: false, error: err.message });
    }
  }

  static async listUsers(_req: AuthRequest, res: Response): Promise<void> {
    try {
      const neonUsers = await NeonUserRepository.findAll();
      if (neonUsers.length > 0) {
        const sanitized = neonUsers.map((u) => ({
          id: u.id,
          username: u.username,
          name: u.name,
          phone: u.phone,
          role: u.role,
          assignedShedId: u.assignedShedId,
          isActive: u.isActive,
          createdAt: u.createdAt,
        }));
        res.json({ success: true, data: sanitized });
        return;
      }

      const users = await User.find()
        .select("-passwordHash -refreshToken")
        .populate("assignedShedId", "name shedNumber");
      res.json({ success: true, data: users });
    } catch (err: any) {
      res.status(500).json({ success: false, error: err.message });
    }
  }

  static async updateUser(req: AuthRequest, res: Response): Promise<void> {
    try {
      const { id } = req.params;
      const { name, phone, role, username, assignedShedId } = req.body;

      if (!id) {
        res.status(400).json({ success: false, error: "User ID is required" });
        return;
      }

      const updates: any = {};
      if (name !== undefined) updates.name = name.trim();
      if (phone !== undefined) updates.phone = phone.trim();
      if (role !== undefined) updates.role = role;
      if (username !== undefined) {
        updates.username = username.toLowerCase().trim();
        const existing = await NeonUserRepository.findByUsername(updates.username);
        if (existing && existing.id !== id) {
          res.status(409).json({ success: false, error: "Username already taken by another user" });
          return;
        }
      }
      if (assignedShedId !== undefined) {
        updates.assignedShedId = assignedShedId || null;
      }

      // 1. Update in Neon PostgreSQL
      const updatedNeon = await NeonUserRepository.update(id, updates);

      // 2. Also sync Mongo fallback
      try {
        const mongoUser = await User.findById(id);
        if (mongoUser) {
          if (updates.name !== undefined) mongoUser.name = updates.name;
          if (updates.phone !== undefined) mongoUser.phone = updates.phone;
          if (updates.role !== undefined) mongoUser.role = updates.role;
          if (updates.username !== undefined) mongoUser.username = updates.username;
          if (updates.assignedShedId !== undefined) mongoUser.assignedShedId = updates.assignedShedId;
          await mongoUser.save();
        }
      } catch (e) {}

      if ((updatedNeon?.role || updates.role) === "worker") {
        try {
          await ensureWorkerLabourRecords();
        } catch (syncErr) {
          console.warn("[Labour] worker sync skipped:", syncErr);
        }
      }

      res.json({
        success: true,
        message: "User updated successfully",
        data: updatedNeon,
      });
    } catch (err: any) {
      res.status(500).json({ success: false, error: err.message || "Failed to update user" });
    }
  }

  static async deleteUser(req: AuthRequest, res: Response): Promise<void> {
    try {
      const { id } = req.params;
      const currentUserId = req.user?.id || req.user?._id;

      if (id === currentUserId) {
        res.status(400).json({
          success: false,
          error: "You cannot delete your own logged-in admin account",
        });
        return;
      }

      // 1. Delete from Neon Postgres
      await NeonUserRepository.delete(id);

      // 2. Delete from Mongo fallback
      try {
        await User.findByIdAndDelete(id);
        await Shed.updateMany({ assignedWorkerId: id }, { $set: { assignedWorkerId: null } });
      } catch (e) {}

      res.json({
        success: true,
        message: "User deleted successfully",
      });
    } catch (err: any) {
      res.status(500).json({ success: false, error: err.message || "Failed to delete user" });
    }
  }
}
