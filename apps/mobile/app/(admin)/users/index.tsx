import React, { useState, useEffect } from "react";
import {
  View,
  Text,
  ScrollView,
  RefreshControl,
  StyleSheet,
  TouchableOpacity,
  Alert,
  Modal,
  useWindowDimensions,
} from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { useTheme } from "../../../src/theme";
import { Card, Badge, Button, Input, showToast, LoadingScreen } from "../../../src/components/ui";
import { apiFetch, getCachedApiData, invalidateApiCache } from "../../../src/api/client";
import { useAuthStore } from "../../../src/store/useAuthStore";
import { useTranslation } from "react-i18next";

export default function UsersManagementScreen() {
  const { colors, typography, spacing } = useTheme();
  const { width } = useWindowDimensions();
  const isNarrow = width < 420;
  const { i18n } = useTranslation();
  const isUrdu = i18n.language === "ur";
  const tx = (en: string, ur: string) => (isUrdu ? ur : en);

  const cachedUsers = getCachedApiData("/api/auth/users");
  const [users, setUsers] = useState<any[]>(cachedUsers || []);
  const [sheds, setSheds] = useState<any[]>(getCachedApiData("/api/sheds") || []);
  const [loading, setLoading] = useState(!cachedUsers);
  const [refreshing, setRefreshing] = useState(false);
  const currentUser = useAuthStore((s) => s.user);

  // Create User Form
  const [showCreateForm, setShowCreateForm] = useState(false);
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("worker123");
  const [name, setName] = useState("");
  const [phone, setPhone] = useState("0300");
  const [role, setRole] = useState<"admin" | "worker">("worker");
  const [assignedShedId, setAssignedShedId] = useState("");
  const [submittingUser, setSubmittingUser] = useState(false);

  // Edit User Modal
  const [editUser, setEditUser] = useState<any | null>(null);
  const [editName, setEditName] = useState("");
  const [editUsername, setEditUsername] = useState("");
  const [editPhone, setEditPhone] = useState("");
  const [editRole, setEditRole] = useState<"admin" | "worker">("worker");
  const [editAssignedShedId, setEditAssignedShedId] = useState<string | null>(null);
  const [savingEdit, setSavingEdit] = useState(false);

  // Delete User Confirmation Modal
  const [deleteTarget, setDeleteTarget] = useState<any | null>(null);
  const [deletingUser, setDeletingUser] = useState(false);

  // Reset Password Modal
  const [resetUser, setResetUser] = useState<any | null>(null);
  const [newPassword, setNewPassword] = useState("");
  const [submittingReset, setSubmittingReset] = useState(false);

  // Reassign Shed Modal
  const [reassignWorker, setReassignWorker] = useState<any | null>(null);
  const [selectedNewShedId, setSelectedNewShedId] = useState<string | null>(null);
  const [submittingReassign, setSubmittingReassign] = useState(false);

  const getShedDisplayName = (u: any) => {
    if (u.assignedShedId && typeof u.assignedShedId === "object" && u.assignedShedId.name) {
      return u.assignedShedId.name;
    }
    const shedId =
      u.assignedShedId?.id ||
      u.assignedShedId?._id ||
      (typeof u.assignedShedId === "string" ? u.assignedShedId : null);
    if (!shedId) return "Koi shed assign nahi";
    const found = sheds.find((s) => (s.id && s.id === shedId) || (s._id && s._id === shedId));
    return found ? found.name : "Shed";
  };

  const handleOpenReassign = (user: any) => {
    setReassignWorker(user);
    const curr =
      user.assignedShedId?.id ||
      user.assignedShedId?._id ||
      user.assignedShedId ||
      null;
    setSelectedNewShedId(curr);
    if (sheds.length === 0) {
      loadData();
    }
  };

  const handleSaveReassign = async () => {
    if (!reassignWorker) return;
    setSubmittingReassign(true);
    try {
      const workerId = reassignWorker.id || reassignWorker._id;
      const prevShedId =
        reassignWorker.assignedShedId?.id ||
        reassignWorker.assignedShedId?._id ||
        (typeof reassignWorker.assignedShedId === "string"
          ? reassignWorker.assignedShedId
          : null);

      if (selectedNewShedId) {
        if (prevShedId && prevShedId !== selectedNewShedId) {
          try {
            await apiFetch(`/api/sheds/${prevShedId}`, {
              method: "PUT",
              body: JSON.stringify({ assignedWorkerId: null }),
            });
          } catch (e) {}
        }
        await apiFetch(`/api/sheds/${selectedNewShedId}`, {
          method: "PUT",
          body: JSON.stringify({ assignedWorkerId: workerId }),
        });
      } else if (prevShedId) {
        await apiFetch(`/api/sheds/${prevShedId}`, {
          method: "PUT",
          body: JSON.stringify({ assignedWorkerId: null }),
        });
      }
      setReassignWorker(null);
      invalidateApiCache("/api/auth/users");
      invalidateApiCache("/api/sheds");
      loadData();
      showToast({
        type: "success",
        title: "Assignment Updated!",
        message: "Worker shed assignment updated successfully.",
      });
      Alert.alert("Success", "Worker shed assignment updated successfully!");
    } catch (e: any) {
      showToast({
        type: "error",
        title: "Update Failed",
        message: e.message || "Failed to update assignment",
      });
      Alert.alert("Error", e.message || "Failed to update assignment");
    } finally {
      setSubmittingReassign(false);
    }
  };

  const handleOpenEdit = (user: any) => {
    setEditUser(user);
    setEditName(user.name || "");
    setEditUsername(user.username || "");
    setEditPhone(user.phone || "");
    setEditRole(user.role || "worker");
    const currShed =
      user.assignedShedId?.id ||
      user.assignedShedId?._id ||
      (typeof user.assignedShedId === "string" ? user.assignedShedId : null);
    setEditAssignedShedId(currShed);
  };

  const handleSaveEdit = async () => {
    if (!editUser) return;
    if (!editName.trim() || !editUsername.trim()) {
      showToast({
        type: "warning",
        title: "Required Fields",
        message: "Name and username are required.",
      });
      Alert.alert("Required", "Name and username are required.");
      return;
    }

    setSavingEdit(true);
    try {
      const userId = editUser.id || editUser._id;
      const res = await apiFetch(`/api/auth/users/${userId}`, {
        method: "PUT",
        body: JSON.stringify({
          name: editName.trim(),
          username: editUsername.trim().toLowerCase(),
          phone: editPhone.trim(),
          role: editRole,
          assignedShedId: editRole === "worker" ? editAssignedShedId : null,
        }),
      });

      if (res.success) {
        showToast({
          type: "success",
          title: "User Updated!",
          message: `${editName} updated successfully.`,
        });
        Alert.alert("Success", `${editName} updated successfully.`);
        setEditUser(null);
        invalidateApiCache("/api/auth/users");
        invalidateApiCache("/api/sheds");
        loadData();
      } else {
        showToast({
          type: "error",
          title: "Update Failed",
          message: res.error || "Failed to update user",
        });
        Alert.alert("Error", res.error || "Failed to update user");
      }
    } catch (err: any) {
      showToast({
        type: "error",
        title: "Error",
        message: err.message,
      });
      Alert.alert("Error", err.message);
    } finally {
      setSavingEdit(false);
    }
  };

  const handlePromptDelete = (user: any) => {
    const userId = user.id || user._id;
    const currentId = currentUser?.id;
    if (userId && currentId && userId === currentId) {
      showToast({
        type: "warning",
        title: "Action Not Allowed",
        message: "You cannot delete your own logged-in admin account.",
      });
      Alert.alert("Notice", "Aap apna active admin account delete nahi kar saktay.");
      return;
    }
    setDeleteTarget(user);
  };

  const handleConfirmDelete = async () => {
    if (!deleteTarget) return;
    setDeletingUser(true);
    try {
      const userId = deleteTarget.id || deleteTarget._id;
      const res = await apiFetch(`/api/auth/users/${userId}`, {
        method: "DELETE",
      });

      if (res.success) {
        showToast({
          type: "success",
          title: "User Deleted!",
          message: `${deleteTarget.name} has been removed.`,
        });
        Alert.alert("Deleted", `${deleteTarget.name} has been removed.`);
        setDeleteTarget(null);
        invalidateApiCache("/api/auth/users");
        invalidateApiCache("/api/sheds");
        loadData();
      } else {
        showToast({
          type: "error",
          title: "Delete Failed",
          message: res.error || "Failed to delete user",
        });
        Alert.alert("Error", res.error || "Failed to delete user");
      }
    } catch (err: any) {
      showToast({
        type: "error",
        title: "Error",
        message: err.message,
      });
      Alert.alert("Error", err.message);
    } finally {
      setDeletingUser(false);
    }
  };

  const handleOpenResetPassword = (user: any) => {
    setResetUser(user);
    setNewPassword("");
  };

  const handleResetPassword = async () => {
    if (!resetUser) return;
    if (!newPassword || newPassword.length < 6) {
      showToast({
        type: "warning",
        title: "Password Too Short",
        message: "New password must be at least 6 characters.",
      });
      Alert.alert("Required", "New password must be at least 6 characters.");
      return;
    }

    setSubmittingReset(true);
    try {
      const userId = resetUser.id || resetUser._id;
      const res = await apiFetch("/api/auth/reset-password", {
        method: "POST",
        body: JSON.stringify({
          userId,
          newPassword,
        }),
      });

      if (res.success) {
        showToast({
          type: "success",
          title: "Password Reset!",
          message: `Password for ${resetUser.name} has been updated.`,
        });
        Alert.alert("Password Updated", `Password for ${resetUser.name} has been reset.`);
        setResetUser(null);
        setNewPassword("");
      } else {
        showToast({
          type: "error",
          title: "Error",
          message: res.error || "Failed to reset password",
        });
        Alert.alert("Error", res.error || "Failed to reset password");
      }
    } catch (err: any) {
      showToast({
        type: "error",
        title: "Error",
        message: err.message,
      });
      Alert.alert("Error", err.message);
    } finally {
      setSubmittingReset(false);
    }
  };

  const loadData = async () => {
    try {
      const userRes = await apiFetch("/api/auth/users");
      if (userRes.success && userRes.data) setUsers(userRes.data);

      const shedRes = await apiFetch("/api/sheds");
      if (shedRes.success && shedRes.data) {
        setSheds(shedRes.data);
        if (!assignedShedId && shedRes.data.length > 0)
          setAssignedShedId(shedRes.data[0].id || shedRes.data[0]._id);
      }
    } catch (err) {
      console.warn(err);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  };

  useEffect(() => {
    loadData();
  }, []);

  const handleCreateUser = async () => {
    if (!username.trim() || !name.trim() || !password.trim()) {
      showToast({
        type: "warning",
        title: "Required Fields",
        message: "Username, name, and password are required.",
      });
      Alert.alert("Required", "Username, name, and password are required.");
      return;
    }

    setSubmittingUser(true);
    try {
      const res = await apiFetch("/api/auth/users", {
        method: "POST",
        body: JSON.stringify({
          username: username.trim().toLowerCase(),
          password: password.trim(),
          name: name.trim(),
          phone: phone.trim(),
          role,
          assignedShedId: role === "worker" ? assignedShedId : null,
        }),
      });

      if (res.success) {
        showToast({
          type: "success",
          title: "User Created!",
          message: `User ${username} created successfully.`,
        });
        Alert.alert("User Created", `User ${username} created successfully.`);
        setShowCreateForm(false);
        setUsername("");
        setName("");
        invalidateApiCache("/api/auth/users");
        invalidateApiCache("/api/sheds");
        loadData();
      } else {
        showToast({
          type: "error",
          title: "Error",
          message: res.error || "Failed to create user",
        });
        Alert.alert("Error", res.error || "Failed to create user");
      }
    } catch (err: any) {
      showToast({
        type: "error",
        title: "Error",
        message: err.message,
      });
      Alert.alert("Error", err.message);
    } finally {
      setSubmittingUser(false);
    }
  };

  if (loading && users.length === 0) {
    return (
      <LoadingScreen
        message={tx("Loading Farm Users & Workers...", "Farm Users Aur Workers Ka Record Load Ho Raha Hai...")}
        subMessage={tx("Fetching worker accounts and shed assignments", "Workers aur assigned sheds ka hisab...")}
      />
    );
  }

  return (
    <ScrollView
      contentContainerStyle={[
        styles.container,
        {
          padding: spacing.base,
          maxWidth: 1000,
          alignSelf: "center",
          width: "100%",
        },
      ]}
      refreshControl={
        <RefreshControl
          refreshing={refreshing}
          onRefresh={() => {
            setRefreshing(true);
            loadData();
          }}
          colors={[colors.primary]}
        />
      }
    >
      <View style={styles.headerRow}>
        <View style={{ flex: 1, minWidth: 220 }}>
          <Text
            style={{
              color: colors.text,
              fontSize: typography.sizes.xl,
              fontWeight: typography.weights.heavy,
            }}
          >
            {tx("User Management", "Users Ka Intizam")}
          </Text>
        </View>

        <Button
          title={showCreateForm ? tx("Cancel", "Mansookh") : tx("Add User", "Naya User")}
          icon={<Ionicons name={showCreateForm ? "close-outline" : "person-add-outline"} size={16} color={colors.white} />}
          size="sm"
          onPress={() => setShowCreateForm(!showCreateForm)}
        />
      </View>

      {/* Create User Form */}
      {showCreateForm ? (
        <Card
          elevated
          style={{ borderColor: colors.primary, marginVertical: 10 }}
        >
          <Text
            style={{
              color: colors.primary,
              fontSize: 16,
              fontWeight: "700",
              marginBottom: 8,
            }}
          >
            Create Farm User Account
          </Text>
          <Input
            label="Username"
            placeholder="e.g. worker5"
            value={username}
            onChangeText={setUsername}
            autoCapitalize="none"
          />
          <Input
            label="Full Name"
            placeholder="e.g. Asghar Ali"
            value={name}
            onChangeText={setName}
          />
          <Input
            label="Phone Number"
            placeholder="0300-1234567"
            value={phone}
            onChangeText={setPhone}
          />
          <Input
            label="Initial Password"
            value={password}
            onChangeText={setPassword}
            secureTextEntry
          />

          <Text
            style={{
              color: colors.text,
              fontSize: 12,
              fontWeight: "600",
              marginBottom: 6,
            }}
          >
            Role:
          </Text>
          <View style={{ flexDirection: "row", marginBottom: 10 }}>
            {(["worker", "admin"] as const).map((r) => (
              <TouchableOpacity
                key={r}
                onPress={() => setRole(r)}
                style={[
                  styles.roleChip,
                  {
                    backgroundColor:
                      role === r ? colors.primary : colors.surface,
                    borderColor: role === r ? colors.primary : colors.border,
                  },
                ]}
              >
                <Text
                  style={{
                    color: role === r ? colors.white : colors.text,
                    fontWeight: "700",
                    fontSize: 12,
                    textTransform: "uppercase",
                  }}
                >
                  {r}
                </Text>
              </TouchableOpacity>
            ))}
          </View>

          {role === "worker" ? (
            <View style={{ marginBottom: 10 }}>
              <Text
                style={{
                  color: colors.text,
                  fontSize: 12,
                  fontWeight: "600",
                  marginBottom: 6,
                }}
              >
                Assign Shed:
              </Text>
              <View style={{ flexDirection: "row", flexWrap: "wrap" }}>
                {sheds.map((s) => {
                  const sId = s.id || s._id;
                  const isSelected = assignedShedId === sId;
                  return (
                    <TouchableOpacity
                      key={sId}
                      onPress={() => setAssignedShedId(sId)}
                      style={[
                        styles.shedChip,
                        {
                          backgroundColor: isSelected
                            ? colors.secondary
                            : colors.surface,
                          borderColor: isSelected
                            ? colors.secondary
                            : colors.border,
                        },
                      ]}
                    >
                      <Text
                        style={{
                          color: isSelected ? colors.white : colors.text,
                          fontSize: 11,
                          fontWeight: "600",
                        }}
                      >
                        {s.name}
                      </Text>
                    </TouchableOpacity>
                  );
                })}
              </View>
            </View>
          ) : null}

          <Button
            title="Create User"
            onPress={handleCreateUser}
            loading={submittingUser}
          />
        </Card>
      ) : null}

      {/* Users List */}
      {users.map((u, idx) => (
        <Card key={u.id || u._id || u.username || `user-${idx}`} elevated style={{ marginVertical: 6 }}>
          <View
            style={{
              flexDirection: "row",
              justifyContent: "space-between",
              alignItems: "center",
              flexWrap: "wrap",
              gap: 8,
            }}
          >
            <View style={{ flex: 1, minWidth: 180 }}>
              <Text
                style={{ color: colors.text, fontSize: 16, fontWeight: "700" }}
              >
                {u.name} ({u.username})
              </Text>
              <Text style={{ color: colors.textMuted, fontSize: 12, marginTop: 2 }}>
                Phone: {u.phone} •{" "}
                {u.role === "admin"
                  ? "Farm Administrator"
                  : `Assigned: ${getShedDisplayName(u)}`}
              </Text>
            </View>

            <Badge
              label={u.role.toUpperCase()}
              variant={u.role === "admin" ? "info" : "success"}
            />
          </View>

          <View
            style={{
              flexDirection: isNarrow ? "column" : "row",
              flexWrap: "wrap",
              gap: 8,
              marginTop: 12,
              paddingTop: 10,
              borderTopWidth: 1,
              borderTopColor: colors.border,
            }}
          >
            <Button
              title={tx("Edit", "Edit")}
              icon={<Ionicons name="pencil-outline" size={15} color={colors.primary} />}
              variant="outline"
              size="sm"
              onPress={() => handleOpenEdit(u)}
              style={{ flex: isNarrow ? undefined : 1, width: isNarrow ? "100%" : undefined }}
            />
            {u.role === "worker" ? (
              <Button
                title={tx("Shed", "Shed")}
                icon={<Ionicons name="business-outline" size={15} color={colors.primary} />}
                variant="outline"
                size="sm"
                onPress={() => handleOpenReassign(u)}
                style={{ flex: isNarrow ? undefined : 1, width: isNarrow ? "100%" : undefined }}
              />
            ) : null}
            <Button
              title={tx("Password", "Password")}
              icon={<Ionicons name="key-outline" size={15} color={colors.primary} />}
              variant="outline"
              size="sm"
              onPress={() => handleOpenResetPassword(u)}
              style={{ flex: isNarrow ? undefined : 1, width: isNarrow ? "100%" : undefined }}
            />
            <Button
              title={tx("Delete", "Delete")}
              icon={<Ionicons name="trash-outline" size={15} color={colors.danger} />}
              variant="outline"
              size="sm"
              onPress={() => handlePromptDelete(u)}
              style={{
                flex: isNarrow ? undefined : 1,
                width: isNarrow ? "100%" : undefined,
                borderColor: colors.danger,
              }}
              textStyle={{ color: colors.danger }}
            />
          </View>
        </Card>
      ))}

      {/* Reassign Shed Modal */}
      <Modal
        visible={!!reassignWorker}
        transparent
        animationType="fade"
        onRequestClose={() => setReassignWorker(null)}
      >
        <View
          style={{
            flex: 1,
            backgroundColor: "rgba(0,0,0,0.5)",
            justifyContent: "center",
            padding: 16,
          }}
        >
          <View
            style={{
              backgroundColor: colors.card,
              borderColor: colors.border,
              borderWidth: 1,
              borderRadius: 14,
              padding: 20,
              maxWidth: 480,
              width: "100%",
              maxHeight: "90%",
              alignSelf: "center",
            }}
          >
            <ScrollView showsVerticalScrollIndicator={false}>
              <View
                style={{
                  flexDirection: "row",
                  justifyContent: "space-between",
                  alignItems: "center",
                  marginBottom: 14,
                }}
              >
                <Text style={{ fontSize: 17, fontWeight: "700", color: colors.text }}>
                  {tx("Assign Shed to", "Shed Assign Baraye")} {reassignWorker?.name}
                </Text>
                <TouchableOpacity onPress={() => setReassignWorker(null)} hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}>
                  <Ionicons name="close" size={22} color={colors.textSecondary} />
                </TouchableOpacity>
              </View>

              <Text style={{ color: colors.textSecondary, fontSize: 13, marginBottom: 12 }}>
                {tx("Select which shed this worker will be in charge of:", "Muntakhib karein ke yeh worker kis shed ka in-charge hoga:")}
              </Text>

              {sheds.length === 0 ? (
                <View style={{ paddingVertical: 12, alignItems: "center" }}>
                  <Text style={{ color: colors.textSecondary, fontSize: 13, marginBottom: 8, textAlign: "center" }}>
                    {tx("Loading sheds or no sheds registered.", "Sheds load ho rahay hain ya koi shed register nahi hai.")}
                  </Text>
                  <TouchableOpacity
                    onPress={loadData}
                    style={{
                      paddingHorizontal: 12,
                      paddingVertical: 6,
                      borderRadius: 6,
                      backgroundColor: colors.surface,
                      borderWidth: 1,
                      borderColor: colors.border,
                    }}
                  >
                    <View style={{ flexDirection: "row", alignItems: "center" }}>
                      <Ionicons
                        name="reload-outline"
                        size={14}
                        color={colors.primary}
                        style={{ marginRight: 4 }}
                      />
                      <Text style={{ fontSize: 12, color: colors.primary, fontWeight: "600" }}>
                        Reload Sheds
                      </Text>
                    </View>
                  </TouchableOpacity>
                </View>
              ) : (
                <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8, marginBottom: 16 }}>
                  <TouchableOpacity
                    key="unassigned"
                    onPress={() => setSelectedNewShedId(null)}
                    style={{
                      paddingHorizontal: 12,
                      paddingVertical: 8,
                      borderRadius: 8,
                      borderWidth: 1,
                      borderColor: selectedNewShedId === null ? colors.danger : colors.border,
                      backgroundColor: selectedNewShedId === null ? colors.danger : colors.surface,
                    }}
                  >
                    <Text
                      style={{
                        fontSize: 12,
                        fontWeight: "600",
                        color: selectedNewShedId === null ? colors.white : colors.text,
                      }}
                    >
                      {tx("Unassigned", "Unassigned")}
                    </Text>
                  </TouchableOpacity>

                  {sheds.map((s) => {
                    const sId = s.id || s._id;
                    const isSelected = selectedNewShedId === sId;
                    return (
                      <TouchableOpacity
                        key={sId}
                        onPress={() => setSelectedNewShedId(sId)}
                        style={{
                          paddingHorizontal: 12,
                          paddingVertical: 8,
                          borderRadius: 8,
                          borderWidth: 1,
                          borderColor: isSelected ? colors.primary : colors.border,
                          backgroundColor: isSelected ? colors.primary : colors.surface,
                        }}
                      >
                        <Text
                          style={{
                            fontSize: 12,
                            fontWeight: "600",
                            color: isSelected ? colors.white : colors.text,
                          }}
                        >
                          {s.name}
                        </Text>
                      </TouchableOpacity>
                    );
                  })}
                </View>
              )}

              <Button
                title="Save Assignment"
                onPress={handleSaveReassign}
                loading={submittingReassign}
              />
            </ScrollView>
          </View>
        </View>
      </Modal>

      {/* Edit User Modal */}
      <Modal
        visible={!!editUser}
        transparent
        animationType="fade"
        onRequestClose={() => setEditUser(null)}
      >
        <View
          style={{
            flex: 1,
            backgroundColor: "rgba(0,0,0,0.5)",
            justifyContent: "center",
            padding: 16,
          }}
        >
          <View
            style={{
              backgroundColor: colors.card,
              borderColor: colors.border,
              borderWidth: 1,
              borderRadius: 14,
              padding: 20,
              maxWidth: 480,
              width: "100%",
              maxHeight: "90%",
              alignSelf: "center",
            }}
          >
            <ScrollView showsVerticalScrollIndicator={false}>
              <View
                style={{
                  flexDirection: "row",
                  justifyContent: "space-between",
                  alignItems: "center",
                  marginBottom: 14,
                }}
              >
                <Text style={{ fontSize: 17, fontWeight: "700", color: colors.text }}>
                  {tx("Edit User Details", "User Ki Maloomat Tabdeel Karein")}
                </Text>
                <TouchableOpacity onPress={() => setEditUser(null)} hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}>
                  <Ionicons name="close" size={22} color={colors.textSecondary} />
                </TouchableOpacity>
              </View>

              <Input
                label={tx("Username", "Username")}
                placeholder="e.g. worker1"
                value={editUsername}
                onChangeText={setEditUsername}
                autoCapitalize="none"
              />
              <Input
                label={tx("Full Name", "Mukammal Naam")}
                placeholder="e.g. Asghar Ali"
                value={editName}
                onChangeText={setEditName}
              />
              <Input
                label={tx("Phone Number", "Phone Number")}
                placeholder="0300-1234567"
                value={editPhone}
                onChangeText={setEditPhone}
              />

              <Text
                style={{
                  color: colors.text,
                  fontSize: 12,
                  fontWeight: "600",
                  marginBottom: 6,
                }}
              >
                {tx("Role:", "Ohda / Role:")}
              </Text>
              <View style={{ flexDirection: "row", marginBottom: 12 }}>
                {(["worker", "admin"] as const).map((r) => (
                  <TouchableOpacity
                    key={r}
                    onPress={() => setEditRole(r)}
                    style={[
                      styles.roleChip,
                      {
                        backgroundColor:
                          editRole === r ? colors.primary : colors.surface,
                        borderColor: editRole === r ? colors.primary : colors.border,
                      },
                    ]}
                  >
                    <Text
                      style={{
                        color: editRole === r ? colors.white : colors.text,
                        fontWeight: "700",
                        fontSize: 12,
                        textTransform: "uppercase",
                      }}
                    >
                      {r}
                    </Text>
                  </TouchableOpacity>
                ))}
              </View>

              {editRole === "worker" ? (
                <View style={{ marginBottom: 16 }}>
                  <Text
                    style={{
                      color: colors.text,
                      fontSize: 12,
                      fontWeight: "600",
                      marginBottom: 6,
                    }}
                  >
                    {tx("Assign Shed:", "Shed Muntakhib Karein:")}
                  </Text>
                  <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 6 }}>
                    <TouchableOpacity
                      key="unassigned-edit"
                      onPress={() => setEditAssignedShedId(null)}
                      style={[
                        styles.shedChip,
                        {
                          backgroundColor:
                            editAssignedShedId === null ? colors.danger : colors.surface,
                          borderColor:
                            editAssignedShedId === null ? colors.danger : colors.border,
                        },
                      ]}
                    >
                      <Text
                        style={{
                          color: editAssignedShedId === null ? colors.white : colors.text,
                          fontSize: 11,
                          fontWeight: "600",
                        }}
                      >
                        {tx("Unassigned / None", "Koi Shed Nahi")}
                      </Text>
                    </TouchableOpacity>

                    {sheds.map((s) => {
                      const sId = s.id || s._id;
                      const isSelected = editAssignedShedId === sId;
                      return (
                        <TouchableOpacity
                          key={sId}
                          onPress={() => setEditAssignedShedId(sId)}
                          style={[
                            styles.shedChip,
                            {
                              backgroundColor: isSelected
                                ? colors.primary
                                : colors.surface,
                              borderColor: isSelected
                                ? colors.primary
                                : colors.border,
                            },
                          ]}
                        >
                          <Text
                            style={{
                              color: isSelected ? colors.white : colors.text,
                              fontSize: 11,
                              fontWeight: "600",
                            }}
                          >
                            {s.name}
                          </Text>
                        </TouchableOpacity>
                      );
                    })}
                  </View>
                </View>
              ) : null}

              <View style={{ flexDirection: "row", gap: 8, marginTop: 8 }}>
                <Button
                  title={tx("Cancel", "Mansookh")}
                  variant="outline"
                  onPress={() => setEditUser(null)}
                  style={{ flex: 1 }}
                  disabled={savingEdit}
                />
                <Button
                  title={tx("Save Changes", "Tabdeeli Mehfooz Karein")}
                  onPress={handleSaveEdit}
                  loading={savingEdit}
                  style={{ flex: 1 }}
                />
              </View>
            </ScrollView>
          </View>
        </View>
      </Modal>

      {/* Reset Password Modal */}
      <Modal
        visible={!!resetUser}
        transparent
        animationType="fade"
        onRequestClose={() => {
          setResetUser(null);
          setNewPassword("");
        }}
      >
        <View
          style={{
            flex: 1,
            backgroundColor: "rgba(0,0,0,0.5)",
            justifyContent: "center",
            padding: 16,
          }}
        >
          <View
            style={{
              backgroundColor: colors.card,
              borderColor: colors.border,
              borderWidth: 1,
              borderRadius: 14,
              padding: 20,
              maxWidth: 440,
              width: "100%",
              alignSelf: "center",
            }}
          >
            <View
              style={{
                flexDirection: "row",
                justifyContent: "space-between",
                alignItems: "center",
                marginBottom: 14,
              }}
            >
              <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
                <View
                  style={{
                    width: 36,
                    height: 36,
                    borderRadius: 18,
                    backgroundColor: colors.primary + "15",
                    alignItems: "center",
                    justifyContent: "center",
                  }}
                >
                  <Ionicons name="key-outline" size={20} color={colors.primary} />
                </View>
                <View>
                  <Text style={{ fontSize: 16, fontWeight: "700", color: colors.text }}>
                    {tx("Reset Password", "Password Reset Karein")}
                  </Text>
                  <Text style={{ fontSize: 12, color: colors.textMuted }}>
                    {resetUser?.name} (@{resetUser?.username})
                  </Text>
                </View>
              </View>
              <TouchableOpacity
                onPress={() => {
                  setResetUser(null);
                  setNewPassword("");
                }}
                hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
              >
                <Ionicons name="close" size={22} color={colors.textSecondary} />
              </TouchableOpacity>
            </View>

            <Text style={{ color: colors.textSecondary, fontSize: 13, marginBottom: 12, lineHeight: 18 }}>
              {tx(
                "Enter a new password for this user. The password must be at least 6 characters.",
                "Is user ke liye naya password darj karein. Password kam az kam 6 characters ka hona chahiye."
              )}
            </Text>

            <Input
              label={tx("New Password", "Naya Password")}
              placeholder="••••••••"
              value={newPassword}
              onChangeText={setNewPassword}
              secureTextEntry
              autoCapitalize="none"
            />

            <View
              style={{
                flexDirection: isNarrow ? "column" : "row",
                gap: 8,
                marginTop: 12,
              }}
            >
              <Button
                title={tx("Cancel", "Mansookh")}
                variant="outline"
                onPress={() => {
                  setResetUser(null);
                  setNewPassword("");
                }}
                style={{ flex: isNarrow ? undefined : 1, width: isNarrow ? "100%" : undefined }}
                disabled={submittingReset}
              />
              <Button
                title={tx("Save Password", "Password Mehfooz Karein")}
                variant="primary"
                onPress={handleResetPassword}
                loading={submittingReset}
                style={{ flex: isNarrow ? undefined : 1, width: isNarrow ? "100%" : undefined }}
              />
            </View>
          </View>
        </View>
      </Modal>

      {/* Delete User Confirmation Modal */}
      <Modal
        visible={!!deleteTarget}
        transparent
        animationType="fade"
        onRequestClose={() => setDeleteTarget(null)}
      >
        <View
          style={{
            flex: 1,
            backgroundColor: "rgba(0,0,0,0.5)",
            justifyContent: "center",
            padding: 16,
          }}
        >
          <View
            style={{
              backgroundColor: colors.card,
              borderColor: colors.border,
              borderWidth: 1,
              borderRadius: 14,
              padding: 20,
              maxWidth: 440,
              width: "100%",
              alignSelf: "center",
            }}
          >
            <View style={{ alignItems: "center", marginBottom: 12 }}>
              <View
                style={{
                  width: 52,
                  height: 52,
                  borderRadius: 26,
                  backgroundColor: colors.danger + "20",
                  alignItems: "center",
                  justifyContent: "center",
                  marginBottom: 10,
                }}
              >
                <Ionicons name="trash-outline" size={28} color={colors.danger} />
              </View>
              <Text
                style={{
                  fontSize: 18,
                  fontWeight: "700",
                  color: colors.text,
                  textAlign: "center",
                }}
              >
                {tx("Delete User?", "User Delete Karein?")}
              </Text>
            </View>

            <Text
              style={{
                fontSize: 14,
                color: colors.textSecondary,
                textAlign: "center",
                lineHeight: 20,
                marginBottom: 16,
              }}
            >
              {tx(
                `Are you sure you want to permanently delete "${deleteTarget?.name}" (@${deleteTarget?.username})? They will lose access immediately and any shed assignment will be unlinked.`,
                `Kya aap waqai user "${deleteTarget?.name}" (@${deleteTarget?.username}) ko delete karna chahte hain? In ka login khatam ho jaye ga aur assigned shed khali ho jaye ga.`
              )}
            </Text>

            <View style={{ flexDirection: "row", gap: 10 }}>
              <Button
                title={tx("Cancel", "Mansookh")}
                variant="outline"
                onPress={() => setDeleteTarget(null)}
                style={{ flex: 1 }}
                disabled={deletingUser}
              />
              <Button
                title={tx("Yes, Delete", "Haan, Delete")}
                variant="danger"
                onPress={handleConfirmDelete}
                loading={deletingUser}
                style={{ flex: 1 }}
              />
            </View>
          </View>
        </View>
      </Modal>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: {
    paddingBottom: 40,
  },
  headerRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    flexWrap: "wrap",
    gap: 10,
    marginBottom: 12,
  },
  roleChip: {
    borderWidth: 1,
    borderRadius: 8,
    paddingVertical: 6,
    paddingHorizontal: 16,
    marginRight: 8,
  },
  shedChip: {
    borderWidth: 1,
    borderRadius: 8,
    paddingVertical: 5,
    paddingHorizontal: 10,
    marginRight: 6,
    marginBottom: 6,
  },
});
