"use client";

import { useEffect, useState } from "react";
import dynamic from "next/dynamic";
import { usePathname } from "next/navigation";
import type { EventData, Props as JoyrideProps, Step } from "react-joyride";

// Dynamically import Joyride (no SSR) and extract the named export Joyride
const Joyride = dynamic<JoyrideProps>(
  () => import("react-joyride").then((mod) => mod.Joyride),
  { ssr: false }
);

const ALL_TOUR_STEPS: Step[] = [
  {
    target: ".dashboard-header",
    content:
      "Welcome to the Golden Fork Employee Management System! Let's take a quick tour of your workspace.",
    skipBeacon: true,
    placement: "bottom",
  },
  {
    target: ".tour-sidebar",
    content:
      "This is your main navigation rail. Access your Dashboard, Team Chat, Leaderboard, and quick actions like Logging a Lead or PTO.",
    placement: "right",
  },
  {
    target: ".tour-command-palette",
    content:
      "Hit Ctrl+K (or Cmd+K) from anywhere in the app to instantly search for Employees, Leads, or jump to any page.",
    placement: "bottom",
  },
  {
    target: ".tour-theme-toggle",
    content:
      "Prefer a different aesthetic? Toggle between Light Mode (Frosted Glass) and Dark Mode (Premium Spatial) instantly.",
    placement: "bottom",
  },
  {
    target: ".tour-notifications",
    content:
      "Your Notification Center. Real-time alerts for incoming chats, assigned leads, and approvals appear here.",
    placement: "bottom",
  },
  {
    target: ".user-profile-menu",
    content:
      "Manage your account, update your avatar, or view your account details.",
    placement: "bottom-end",
  },
  {
    target: ".tour-stats",
    content:
      "For Managers: Get a bird's-eye view of your organization. Track Active Pipeline, Conversion Rates, and Stagnant Leads.",
    placement: "bottom",
  },
  {
    target: ".tour-leaderboard",
    content:
      "Monitor top performing sales reps in real-time as leads convert.",
    placement: "top",
  },
];

function isTargetVisible(target: Step["target"]): boolean {
  if (typeof document === "undefined" || typeof target !== "string") return false;
  const el = document.querySelector<HTMLElement>(target);
  if (!el) return false;
  const style = window.getComputedStyle(el);
  if (style.display === "none" || style.visibility === "hidden") return false;
  const rect = el.getBoundingClientRect();
  return rect.width > 0 && rect.height > 0;
}

export default function Onboarding() {
  const [run, setRun] = useState(false);
  const [activeSteps, setActiveSteps] = useState<Step[]>([]);
  const pathname = usePathname();

  useEffect(() => {
    // Only offer the walkthrough on the main dashboard, never on form or chat routes
    if (pathname !== "/") {
      setRun(false);
      return;
    }
    try {
      const hasSeenTour = window.localStorage.getItem("gf_tour_completed");
      if (!hasSeenTour) {
        const timer = setTimeout(() => {
          const visibleSteps = ALL_TOUR_STEPS.filter((step) => isTargetVisible(step.target));
          if (visibleSteps.length > 0) {
            setActiveSteps(visibleSteps);
            setRun(true);
          }
        }, 1500);
        return () => clearTimeout(timer);
      }
    } catch {
      // Ignore storage errors in restricted WebViews / private mode
    }
  }, [pathname]);

  const handleJoyrideEvent = (data: EventData) => {
    const { status, action, type } = data;
    const shouldEnd =
      status === "finished" ||
      status === "skipped" ||
      type === "tour:end" ||
      action === "skip" ||
      action === "close";

    if (shouldEnd) {
      setRun(false);
      try {
        window.localStorage.setItem("gf_tour_completed", "true");
      } catch {
        // Ignore storage errors
      }
    }
  };

  if (!run || activeSteps.length === 0) return null;

  return (
    <Joyride
      steps={activeSteps}
      run={run}
      continuous
      scrollToFirstStep
      onEvent={handleJoyrideEvent}
      locale={{ skip: "Skip Tutorial" }}
      options={{
        primaryColor: "#9333ea",
        zIndex: 10000,
        showProgress: true,
        buttons: ["back", "close", "primary", "skip"],
        closeButtonAction: "skip",
        overlayClickAction: "close",
      }}
      styles={{
        tooltip: {
          borderRadius: "1rem",
          boxShadow: "0 4px 30px rgba(0, 0, 0, 0.1)",
        },
      }}
    />
  );
}
