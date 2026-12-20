import { describe, expect, test, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { TelegramProvider } from "../telegram/TelegramProvider";
import { I18nProvider } from "../i18n/I18nProvider";
import { createFakeRuntime } from "../telegram/fake-runtime";
import { CheckButton } from "./CheckButton";
import { ProgressRing } from "./ProgressRing";
import { ListRow } from "./ListRow";
import { Stepper } from "./Stepper";

describe("CheckButton", () => {
  test("is one tappable control while pending and none once logged", async () => {
    const onClick = vi.fn();
    const view = render(<CheckButton state="pending" label="Log working set 1" onClick={onClick} />);

    await userEvent.click(screen.getByRole("button", { name: "Log working set 1" }));
    expect(onClick).toHaveBeenCalledTimes(1);

    view.rerender(<CheckButton state="logged" label="Log working set 1" />);
    expect(screen.queryByRole("button")).toBeNull();
    expect(screen.getByRole("img", { name: "Log working set 1" })).toBeInTheDocument();

    view.rerender(<CheckButton state="failed" label="Log working set 1" onClick={onClick} />);
    const retry = screen.getByRole("button", { name: "Log working set 1" });
    expect(retry).toHaveTextContent("Retry");
  });

  test("is not tappable while saving, so a set cannot be sent twice", () => {
    render(<CheckButton state="saving" label="Log working set 1" onClick={() => {}} />);

    expect(screen.queryByRole("button")).toBeNull();
    expect(screen.getByRole("img", { name: "Log working set 1" })).toBeInTheDocument();
  });
});

describe("ProgressRing", () => {
  function offsetOf(container: HTMLElement): number {
    const arc = container.querySelector("[data-ring-arc]");
    return Number(arc?.getAttribute("stroke-dashoffset"));
  }

  function circumferenceOf(container: HTMLElement): number {
    const arc = container.querySelector("[data-ring-arc]");
    return Number(arc?.getAttribute("stroke-dasharray"));
  }

  test("clamps and labels", () => {
    const full = render(<ProgressRing fraction={1.7} size={40} stroke={4} label="2 of 3 workouts" />);
    expect(offsetOf(full.container)).toBe(0);
    expect(screen.getByRole("img", { name: "2 of 3 workouts" })).toBeInTheDocument();
    full.unmount();

    const empty = render(<ProgressRing fraction={-1} size={40} stroke={4} label="none" />);
    expect(offsetOf(empty.container)).toBeCloseTo(circumferenceOf(empty.container));
  });
});

describe("ListRow", () => {
  test("is a button only when it does something", async () => {
    const onClick = vi.fn();
    const view = render(
      <ul>
        <ListRow primary="Mon" secondary="Push day" />
      </ul>,
    );
    expect(screen.queryByRole("button")).toBeNull();
    expect(screen.getByText("Push day")).toBeInTheDocument();

    view.rerender(
      <ul>
        <ListRow primary="Mon" secondary="Push day" onClick={onClick} chevron />
      </ul>,
    );
    await userEvent.click(screen.getByRole("button", { name: /Push day/ }));
    expect(onClick).toHaveBeenCalledTimes(1);
  });
});

describe("Stepper", () => {
  test("reports a selection haptic per step", async () => {
    const runtime = createFakeRuntime();
    function Harness() {
      return (
        <TelegramProvider runtime={runtime}>
        <I18nProvider>
          <Stepper value={80} step={2.5} min={0} max={500} label="weight" onChange={() => {}} />
        </I18nProvider>
        </TelegramProvider>
      );
    }
    render(<Harness />);

    await userEvent.click(screen.getByRole("button", { name: "Increase weight" }));
    await userEvent.click(screen.getByRole("button", { name: "Increase weight" }));

    expect(runtime.selections).toBe(2);
  });
});
