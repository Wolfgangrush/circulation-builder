import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { App, formatDate, formatLocalIsoDate } from "./App";

afterEach(() => {
  cleanup();
  vi.useRealTimers();
  vi.restoreAllMocks();
});

describe("App helpers and form behaviour", () => {
  it("formats local YYYY-MM-DD dates from local calendar fields rather than UTC", () => {
    const localMidnightPlus15 = new Date(2026, 9, 10, 0, 15, 0);
    vi.spyOn(localMidnightPlus15, "toISOString").mockReturnValue("2026-10-09T18:45:00.000Z");

    expect(formatLocalIsoDate(localMidnightPlus15)).toBe("2026-10-10");
  });

  it("initialises and resets the slip date using the current local date", () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date(2026, 9, 10, 23, 59, 0));

    render(<App />);
    expect(screen.getByLabelText("Date of slip")).toHaveValue("2026-10-10");

    vi.setSystemTime(new Date(2026, 9, 11, 0, 5, 0));
    fireEvent.click(screen.getByRole("button", { name: "Reset" }));
    expect(screen.getByLabelText("Date of slip")).toHaveValue("2026-10-11");
  });

  it("formats slip dates in DD/MM/YYYY for the printed preview", () => {
    expect(formatDate("")).toBe("");
    expect(formatDate("2026-10-12")).toBe("12/10/2026");
  });

  it("closes CaseTypeSearch and resets active option on blur and outside click while keeping option click selection", () => {
    render(<App />);
    const input = screen.getByLabelText("Court case type");

    fireEvent.focus(input);
    expect(input).toHaveAttribute("aria-expanded", "true");
    fireEvent.keyDown(input, { key: "ArrowDown" });
    expect(input.getAttribute("aria-activedescendant")).toBeTruthy();

    fireEvent.blur(input);
    expect(input).toHaveAttribute("aria-expanded", "false");
    expect(input).not.toHaveAttribute("aria-activedescendant");
    expect(screen.queryByRole("listbox")).toBeNull();

    fireEvent.focus(input);
    expect(screen.getByRole("listbox")).toBeInTheDocument();
    fireEvent.mouseDown(document.body);
    expect(screen.queryByRole("listbox")).toBeNull();

    fireEvent.focus(input);
    fireEvent.change(input, { target: { value: "APL" } });
    const option = screen.getByRole("option", { name: /APL.*Criminal Appln\. U\/s 482/i });
    fireEvent.mouseDown(option);
    expect(screen.getByRole("listbox")).toBeInTheDocument();
    fireEvent.click(option);
    expect(input).toHaveValue("APL — Criminal Appln. U/s 482");
    expect(screen.queryByRole("listbox")).toBeNull();
  });

  it("shows a truncation notice in CaseTypeSearch when matches exceed 60 entries", () => {
    render(<App />);
    const input = screen.getByLabelText("Court case type");

    fireEvent.focus(input);
    const listbox = screen.getByRole("listbox");
    expect(within(listbox).getAllByRole("option")).toHaveLength(60);
    expect(listbox).toHaveTextContent(/Showing 60 of \d+ matching types/i);

    fireEvent.change(input, { target: { value: "APL" } });
    expect(listbox).not.toHaveTextContent(/Showing 60 of/i);
  });

  it("gives each radio group a shared name attribute for keyboard navigation", () => {
    render(<App />);

    const routeRadios = [
      screen.getByLabelText("Registered case"),
      screen.getByLabelText("Stamp / lodging case"),
      screen.getByLabelText("e-Filing reference")
    ];
    for (const radio of routeRadios) {
      expect(radio).toHaveAttribute("name", "case-identity-route");
    }

    const sideRadios = [
      screen.getByLabelText("Appellate Side"),
      screen.getByLabelText("Original Side")
    ];
    for (const radio of sideRadios) {
      expect(radio).toHaveAttribute("name", "court-side");
    }
  });

  it("hides Number and Year and allows manual case references without them", () => {
    render(<App />);
    fireEvent.click(screen.getByLabelText(/Type missing from catalogue/));

    expect(screen.queryByLabelText("Number")).toBeNull();
    expect(screen.queryByLabelText("Year")).toBeNull();

    fireEvent.change(screen.getByLabelText("Case reference exactly as it should print"), {
      target: { value: "WP(ST)/101/2026" }
    });
    fireEvent.click(screen.getByLabelText(/I have checked this exact printed reference/));
    fireEvent.change(screen.getByLabelText("Circulation category"), { target: { value: "SERVICE MATTERS" } });
    fireEvent.change(screen.getByLabelText("Name of parties"), { target: { value: "Synthetic Petitioner v. Synthetic State" } });
    fireEvent.change(screen.getByLabelText("Date sought for listing"), { target: { value: "2026-10-12" } });
    fireEvent.change(screen.getByLabelText(/Synopsis of matter/), { target: { value: "Synthetic urgent matter." } });
    fireEvent.change(screen.getByLabelText("Name of advocate"), { target: { value: "Synthetic Advocate" } });

    expect(screen.getByRole("button", { name: "Print / Save as PDF" })).toBeEnabled();
    expect(screen.getByLabelText("Circulation slip preview")).toHaveTextContent("WP(ST)/101/2026");
  });

  it("updates SlipPreview and clears structured fields when switching routes", () => {
    render(<App />);

    const caseTypeInput = screen.getByLabelText("Court case type");
    fireEvent.focus(caseTypeInput);
    fireEvent.change(caseTypeInput, { target: { value: "APL" } });
    fireEvent.click(screen.getByRole("option", { name: /APL.*Criminal Appln\. U\/s 482/i }));
    fireEvent.change(screen.getByLabelText("Number"), { target: { value: "90001" } });
    fireEvent.change(screen.getByLabelText("Year"), { target: { value: "2026" } });
    expect(screen.getByLabelText("Generated case reference")).toHaveValue("APL Criminal Appln. U/s 482 — 90001/2026");

    fireEvent.click(screen.getByLabelText(/Mark as FRESH MATTER/));
    fireEvent.change(screen.getByLabelText("Date sought for listing"), { target: { value: "2026-10-12" } });
    const preview = screen.getByLabelText("Circulation slip preview");
    expect(preview).toHaveTextContent("FRESH MATTER");
    expect(preview).toHaveTextContent("12/10/2026");

    fireEvent.click(screen.getByLabelText("e-Filing reference"));
    fireEvent.change(screen.getByLabelText("e-Filing number"), { target: { value: "AMH20200000000C202600001" } });
    expect(preview).toHaveTextContent("e-Filing No. AMH20200000000C202600001");

    fireEvent.click(screen.getByLabelText("Registered case"));
    expect(screen.getByLabelText("Number")).toHaveValue("");
    expect(screen.getByLabelText("Year")).toHaveValue("");
  });

  it("blocks printing on synopsis overflow and A4 paper overflow", () => {
    const { container } = render(<App />);

    const synopsisOutput = container.querySelector(".synopsis-output") as HTMLDivElement;
    Object.defineProperty(synopsisOutput, "clientHeight", { configurable: true, value: 150 });
    Object.defineProperty(synopsisOutput, "scrollHeight", { configurable: true, value: 220 });
    fireEvent.change(screen.getByLabelText(/Synopsis of matter/), { target: { value: "Long synopsis" } });
    expect(screen.getByText("Synopsis does not fit the A4 preview. Shorten it before printing.")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Print / Save as PDF" })).toBeDisabled();

    const paper = screen.getByLabelText("Circulation slip preview");
    vi.spyOn(paper, "getBoundingClientRect").mockReturnValue({ height: 1200 } as DOMRect);
    fireEvent.change(screen.getByLabelText("Name of parties"), { target: { value: "Synthetic Petitioner v. Synthetic State" } });
    expect(screen.getByText("The completed slip does not fit one A4 page. Shorten the entered text before printing.")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Print / Save as PDF" })).toBeDisabled();
  });
});
