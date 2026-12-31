import { act, cleanup, render } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";
import LockTimerArc from "../LockTimerArc";

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

it("handles Personal, Team and Open transitions without leaving a stale frame", () => {
  const frames = new Map<number, FrameRequestCallback>();
  let id = 0;
  vi.stubGlobal("requestAnimationFrame", (callback: FrameRequestCallback) => {
    frames.set(++id, callback);
    return id;
  });
  vi.stubGlobal("cancelAnimationFrame", (key: number) => frames.delete(key));
  const { container, rerender, unmount } = render(<LockTimerArc active campaignType="Personal" />);
  expect(container.firstChild).toBeNull();
  expect(frames.size).toBe(0);
  rerender(<LockTimerArc active campaignType="Team" />);
  expect(frames.size).toBe(1);
  act(() => {
    frames.get(id)!(0);
    frames.clear();
  });
  expect(container.firstChild).not.toBeNull();
  rerender(<LockTimerArc active campaignType="Personal" />);
  expect(container.firstChild).toBeNull();
  rerender(<LockTimerArc active campaignType="Open" />);
  expect(frames.size).toBe(1);
  rerender(<LockTimerArc active={false} campaignType="Open" />);
  expect(frames.size).toBe(0);
  expect(container.firstChild).toBeNull();
  rerender(<LockTimerArc active campaignType="Team" />);
  unmount();
  expect(frames.size).toBe(0);
});
