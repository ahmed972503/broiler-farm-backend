import React from "react";
import { render, fireEvent, waitFor } from "@testing-library/react-native";
import DailyEntryScreen from "../../app/(worker)/daily-entry";
import { OfflineStore } from "../db/offlineStore";
import { useAuthStore } from "../store/useAuthStore";
import { WORKER_SHIFT_TIME_ENABLED } from "../features/flags";

describe("Worker Daily Entry Screen Component Tests", () => {
  beforeEach(() => {
    OfflineStore.__resetForTests();
    useAuthStore.setState({
      user: {
        id: "worker-1",
        username: "worker1",
        name: "Ali",
        phone: "+92000",
        role: "worker",
        assignedShedId: "shed-1",
        shed: {
          id: "shed-1",
          name: "Shed 1",
          shedNumber: 1,
          currentBatchId: "batch-active",
        },
      },
      token: "mock-worker-jwt",
      isAuthenticated: true,
    });
  });

  it("renders Roman Urdu header and core feed/mortality inputs", async () => {
    const { getByText, getByTestId } = render(<DailyEntryScreen />);

    expect(getByText(/Rozana Choozon Ka Khata/i)).toBeTruthy();
    expect(getByTestId("feed-day-input")).toBeTruthy();
    expect(getByTestId("feed-night-input")).toBeTruthy();
    expect(getByTestId("feed-closing-input")).toBeTruthy();
    expect(getByTestId("custom-column-es-input")).toBeTruthy();
    expect(getByTestId("submit-daily-entry-btn")).toBeTruthy();

    if (WORKER_SHIFT_TIME_ENABLED) {
      expect(getByText("Din Ka Shift")).toBeTruthy();
      expect(getByTestId("shift-tab-day")).toBeTruthy();
    }
  });

  it("accepts day/night feed and mortality values", async () => {
    const { getByTestId } = render(<DailyEntryScreen />);

    fireEvent.changeText(getByTestId("feed-day-input"), "4");
    fireEvent.changeText(getByTestId("feed-night-input"), "3");
    fireEvent.changeText(getByTestId("mort-day-input"), "2");
    fireEvent.changeText(getByTestId("mort-night-input"), "1");

    expect(getByTestId("feed-day-input").props.value).toBe("4");
    expect(getByTestId("feed-night-input").props.value).toBe("3");
  });

  it("flags feed stock shortage when reported closing is below expected", async () => {
    const { getByTestId, findByTestId, getByText } = render(
      <DailyEntryScreen />,
    );

    fireEvent.changeText(getByTestId("feed-opening-input"), "50");
    fireEvent.changeText(getByTestId("feed-day-input"), "4");
    fireEvent.changeText(getByTestId("feed-night-input"), "4");
    fireEvent.changeText(getByTestId("feed-closing-input"), "35");

    const badge = await findByTestId("feed-shortage-badge");
    expect(badge).toBeTruthy();
    // Default jest i18n language is Roman Urdu
    expect(getByText(/Stock Ki Kami/i)).toBeTruthy();
  });

  it("submits DAILY_RECORD offline with E.S. separate from culls (REQ-CHO-01)", async () => {
    const enqueueSpy = jest.spyOn(OfflineStore, "enqueueMutation");

    const { getByTestId, getByText } = render(<DailyEntryScreen />);

    fireEvent.changeText(getByTestId("feed-day-input"), "4");
    fireEvent.changeText(getByTestId("feed-night-input"), "0");
    fireEvent.changeText(getByTestId("custom-column-es-input"), "12");

    fireEvent.press(getByTestId("submit-daily-entry-btn"));

    await waitFor(() => {
      expect(enqueueSpy).toHaveBeenCalledWith(
        "DAILY_RECORD",
        "CREATE",
        expect.objectContaining({
          shift: WORKER_SHIFT_TIME_ENABLED ? "day" : "full",
          feedUsedDayShiftBags: 4,
          customColumnES: 12,
          culls: 0,
        }),
      );
      expect(getByTestId("saved-offline-banner")).toBeTruthy();
    });
  });
});
