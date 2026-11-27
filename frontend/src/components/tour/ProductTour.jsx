import React, { useCallback, useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';

const TOUR_FLAG = 'stempal_tour_done';

const readTourFlag = () => {
  try {
    return localStorage.getItem(TOUR_FLAG) === 'true';
  } catch {
    return false;
  }
};

const writeTourFlag = () => {
  try {
    localStorage.setItem(TOUR_FLAG, 'true');
  } catch {
    /* localStorage can be unavailable in private browsing */
  }
};

const prefersReducedMotion = () => {
  if (typeof window === 'undefined') return false;
  if (document.documentElement.dataset.reduceMotion === 'true') return true;
  return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
};

/* Short, factual copy for the sidebar links that exist in Layout.jsx. */
const NAV_COPY = {
  '/dashboard': {
    title: 'Dashboard',
    body: 'Your greeting banner, live clock, and a quick overview of your study progress.',
  },
  '/reviewer': {
    title: 'AI Reviewer',
    body: 'Upload a PDF or paste your notes and get an auto-generated reviewer, powered by Gemini.',
  },
  '/flashcards': {
    title: 'Flashcards',
    body: 'Create and study flashcards to reinforce what you have learned.',
  },
  '/quiz': {
    title: 'Quizzes',
    body: 'Practice with multiple choice, identification, and true/false questions.',
  },
  '/crossword': {
    title: 'Crossword',
    body: 'Review STEM vocabulary by solving a generated crossword puzzle.',
  },
  '/multiplayer': {
    title: 'Multiplayer Quiz',
    body: 'Join a live quiz room and compete with other students in real time.',
  },
  '/pomodoro': {
    title: 'Pomodoro',
    body: 'Run focused study sessions with a built-in timer.',
  },
  '/breaks': {
    title: 'Smart Break',
    body: 'Get a break recommendation when it is time to step away from studying.',
  },
  '/history': {
    title: 'History',
    body: 'Look back at the reviewers and quizzes you have generated.',
  },
  '/leaderboard': {
    title: 'Leaderboard',
    body: 'See how your quiz results compare with other students.',
  },
};

/*
 * Steps are defined in one editable array. Nav steps are read from the DOM in
 * sidebar order; missing targets are skipped at runtime.
 */
const buildTourSteps = () => {
  const navLinks = Array.from(document.querySelectorAll('nav a[data-tour^="nav-"]'));

  const navSteps = navLinks.map((link) => {
    const attr = link.getAttribute('data-tour');
    const path = attr.slice('nav-'.length);
    const label = link.getAttribute('data-tour-label') || link.textContent.trim() || path;
    const copy = NAV_COPY[path] || {
      title: label,
      body: `Open ${label} from the sidebar whenever you need it.`,
    };

    return {
      target: `[data-tour="${attr}"]`,
      title: copy.title,
      body: copy.body,
      placement: 'right',
      onEnter: null,
    };
  });

  return [
    ...navSteps,
    {
      target: '[data-tour="header"]',
      title: 'Top bar controls',
      body: 'Use the sidebar toggle, notifications bell, theme toggle, and avatar to control your workspace.',
      placement: 'bottom',
      onEnter: null,
    },
    {
      target: '[data-tour="ai-status"]',
      title: 'Gemini AI status',
      body: 'This pill means Gemini AI is connected and can generate content live. In a local demo without an API key, AI requests fail; quiz and crossword tools use built-in fallback banks, while reviewers ask you to configure the key.',
      placement: 'right',
      onEnter: null,
    },
    {
      target: null,
      title: "You're all set!",
      body: 'You now know the main areas of STEMPal. Start on the Dashboard or jump straight into an AI Reviewer.',
      placement: 'center',
      onEnter: null,
    },
  ];
};

const ProductTour = ({ user, collapsed, setCollapsed, sidebarOpen, setSidebarOpen, replayToken }) => {
  const [showWelcome, setShowWelcome] = useState(false);
  const [active, setActive] = useState(false);
  const [steps, setSteps] = useState([]);
  const [index, setIndex] = useState(0);
  const [spot, setSpot] = useState(null);

  const tooltipRef = useRef(null);
  const welcomeRef = useRef(null);
  const previousFocusRef = useRef(null);
  const restoreRef = useRef(null);

  const firstName = (user?.fullname || '').trim().split(' ')[0];
  const currentStep = steps[index];
  const total = steps.length;

  const restoreLayout = useCallback(() => {
    const previous = restoreRef.current;
    if (!previous) return;
    restoreRef.current = null;
    if (typeof previous.collapsed === 'boolean') setCollapsed(previous.collapsed);
    if (typeof previous.sidebarOpen === 'boolean') setSidebarOpen(previous.sidebarOpen);
  }, [setCollapsed, setSidebarOpen]);

  const closeTour = useCallback(() => {
    writeTourFlag();
    restoreLayout();
    setActive(false);
    setSteps([]);
    setIndex(0);
    setSpot(null);

    const element = previousFocusRef.current;
    previousFocusRef.current = null;
    if (element && typeof element.focus === 'function') {
      requestAnimationFrame(() => element.focus());
    }
  }, [restoreLayout]);

  const beginTour = useCallback(() => {
    if (!previousFocusRef.current) previousFocusRef.current = document.activeElement;
    setSteps(buildTourSteps());
    setShowWelcome(false);
    setIndex(0);
    setSpot(null);
    setActive(true);
  }, []);

  const handleStart = useCallback(() => {
    writeTourFlag();
    beginTour();
  }, [beginTour]);

  const handleSkipWelcome = useCallback(() => {
    writeTourFlag();
    setShowWelcome(false);
    const element = previousFocusRef.current;
    previousFocusRef.current = null;
    if (element && typeof element.focus === 'function') {
      requestAnimationFrame(() => element.focus());
    }
  }, []);

  const goTo = useCallback(
    (next) => {
      setIndex((current) => Math.max(0, Math.min(next, total - 1)));
    },
    [total],
  );

  const goNext = useCallback(() => {
    if (index >= total - 1) closeTour();
    else goTo(index + 1);
  }, [index, total, closeTour, goTo]);

  const goBack = useCallback(() => {
    goTo(index - 1);
  }, [index, goTo]);

  /* First visit only. Replay is always an explicit action. */
  useEffect(() => {
    if (!readTourFlag()) {
      previousFocusRef.current = document.activeElement;
      setShowWelcome(true);
    }
  }, []);

  useEffect(() => {
    if (replayToken === 0) return;
    beginTour();
  }, [replayToken, beginTour]);

  useEffect(() => {
    if (showWelcome && welcomeRef.current) welcomeRef.current.focus();
  }, [showWelcome]);

  useEffect(() => {
    if (active && tooltipRef.current) tooltipRef.current.focus();
  }, [active, index]);

  useEffect(() => {
    if (active && typeof currentStep?.onEnter === 'function') currentStep.onEnter();
  }, [active, currentStep]);

  /* Open a collapsed sidebar / off-canvas drawer before spotlighting it. */
  useEffect(() => {
    if (!active || !steps.length) return;
    const step = steps[index];
    if (!step?.target) return;

    const element = document.querySelector(step.target);
    if (!element || !element.closest('aside')) return;

    const mobile = window.innerWidth < 768;
    if (mobile && !sidebarOpen) {
      restoreRef.current = restoreRef.current || { collapsed, sidebarOpen };
      setSidebarOpen(true);
    } else if (!mobile && window.innerWidth >= 1024 && collapsed) {
      restoreRef.current = restoreRef.current || { collapsed, sidebarOpen };
      setCollapsed(false);
    }
  }, [active, index, steps, collapsed, sidebarOpen, setCollapsed, setSidebarOpen]);

  const updateSpotlight = useCallback(() => {
    if (!active || !steps.length) return;
    const step = steps[index];
    const tooltip = tooltipRef.current;
    if (!tooltip) return;

    const mobileViewport = window.innerWidth < 768;

    if (!step.target) {
      setSpot({
        target: null,
        mobile: mobileViewport,
        tooltip: { centered: !mobileViewport },
      });
      return;
    }

    const element = document.querySelector(step.target);
    if (!element) {
      let next = index + 1;
      while (next < steps.length && steps[next].target && !document.querySelector(steps[next].target)) {
        next += 1;
      }
      if (next < steps.length) setIndex(next);
      else closeTour();
      return;
    }

    const rect = element.getBoundingClientRect();
    const pad = 6;
    const target = {
      top: Math.max(0, rect.top - pad),
      left: Math.max(0, rect.left - pad),
      width: Math.min(window.innerWidth, rect.width + pad * 2),
      height: Math.min(window.innerHeight, rect.height + pad * 2),
    };

    const viewportWidth = window.innerWidth;
    const viewportHeight = window.innerHeight;
    const tooltipWidth = tooltip.offsetWidth || 340;
    const tooltipHeight = tooltip.offsetHeight || 180;
    const margin = 12;
    const gap = 16;

    if (viewportWidth < 768) {
      setSpot({ target, mobile: true, tooltip: null });
      return;
    }

    const placement = step.placement === 'bottom' ? 'bottom' : 'right';
    let left;
    let top;

    if (placement === 'bottom') {
      left = rect.left + rect.width / 2 - tooltipWidth / 2;
      top = rect.bottom + gap;
      if (top + tooltipHeight > viewportHeight - margin) {
        top = Math.max(margin, rect.top - tooltipHeight - gap);
      }
    } else {
      left = rect.right + gap;
      top = rect.top + rect.height / 2 - tooltipHeight / 2;
      if (left + tooltipWidth > viewportWidth - margin) {
        left = Math.max(margin, rect.left - tooltipWidth - gap);
      }
    }

    left = Math.max(margin, Math.min(left, viewportWidth - tooltipWidth - margin));
    top = Math.max(margin, Math.min(top, viewportHeight - tooltipHeight - margin));

    setSpot({ target, mobile: false, tooltip: { left, top, placement } });
  }, [active, steps, index, closeTour]);

  useEffect(() => {
    if (!active) return;
    const step = steps[index];
    const element = step?.target ? document.querySelector(step.target) : null;

    if (element) {
      element.scrollIntoView({
        behavior: prefersReducedMotion() ? 'auto' : 'smooth',
        block: 'center',
        inline: 'nearest',
      });
    }

    const frame = requestAnimationFrame(updateSpotlight);
    const delay = prefersReducedMotion() ? 0 : 80;
    const settle = prefersReducedMotion() ? 0 : 360;
    const timerOne = setTimeout(updateSpotlight, delay);
    const timerTwo = setTimeout(updateSpotlight, settle);

    return () => {
      cancelAnimationFrame(frame);
      clearTimeout(timerOne);
      clearTimeout(timerTwo);
    };
  }, [active, index, steps, collapsed, sidebarOpen, updateSpotlight]);

  useEffect(() => {
    if (!active) return;
    const reflow = () => updateSpotlight();
    window.addEventListener('resize', reflow);
    window.addEventListener('scroll', reflow, true);
    return () => {
      window.removeEventListener('resize', reflow);
      window.removeEventListener('scroll', reflow, true);
    };
  }, [active, updateSpotlight]);

  const trapFocus = useCallback((event, container) => {
    if (!container) return;
    const focusable = container.querySelectorAll(
      'button:not([disabled]), [href], input, select, textarea, [tabindex]:not([tabindex="-1"])',
    );
    if (!focusable.length) {
      event.preventDefault();
      container.focus();
      return;
    }
    const first = focusable[0];
    const last = focusable[focusable.length - 1];
    if (event.shiftKey && document.activeElement === first) {
      event.preventDefault();
      last.focus();
    } else if (!event.shiftKey && document.activeElement === last) {
      event.preventDefault();
      first.focus();
    } else if (!container.contains(document.activeElement)) {
      event.preventDefault();
      first.focus();
    }
  }, []);

  useEffect(() => {
    if (!showWelcome && !active) return;

    const handleKeyDown = (event) => {
      const container = showWelcome ? welcomeRef.current : tooltipRef.current;

      if (event.key === 'Escape') {
        event.preventDefault();
        if (showWelcome) handleSkipWelcome();
        else closeTour();
        return;
      }
      if (event.key === 'Tab') {
        trapFocus(event, container);
        return;
      }
      const onButton = event.target instanceof Element && event.target.closest('button');

      if (showWelcome) {
        if (event.key === 'Enter' && !onButton) {
          event.preventDefault();
          handleStart();
        }
        return;
      }
      if (event.key === 'ArrowRight' || event.key === 'Enter') {
        if (event.key === 'Enter' && onButton) return;
        event.preventDefault();
        goNext();
      } else if (event.key === 'ArrowLeft') {
        event.preventDefault();
        goBack();
      }
    };

    document.addEventListener('keydown', handleKeyDown, true);
    return () => document.removeEventListener('keydown', handleKeyDown, true);
  }, [showWelcome, active, handleStart, handleSkipWelcome, closeTour, goNext, goBack, trapFocus]);

  let tooltipStyle = { visibility: 'hidden' };
  if (spot && !spot.mobile) {
    tooltipStyle = spot.tooltip.centered
      ? { left: '50%', top: '50%' }
      : { left: spot.tooltip.left, top: spot.tooltip.top };
  } else if (spot && spot.mobile) {
    tooltipStyle = undefined;
  }

  const tooltipClass = [
    'tour-tooltip',
    spot?.tooltip?.centered ? 'tour-tooltip--center' : '',
    spot?.tooltip?.placement ? `tour-tooltip--${spot.tooltip.placement}` : '',
  ]
    .filter(Boolean)
    .join(' ');

  return createPortal(
    <div className="tour-layer" onClick={(event) => event.stopPropagation()}>
      {showWelcome && (
        <div
          className="tour-welcome"
          ref={welcomeRef}
          role="dialog"
          aria-modal="true"
          aria-labelledby="tour-welcome-title"
          aria-describedby="tour-welcome-desc"
          tabIndex={-1}
        >
          <div className="tour-mark" aria-hidden="true">✦</div>
          <h2 id="tour-welcome-title" className="tour-welcome-title">
            {firstName ? `Welcome to STEMPal, ${firstName}!` : 'Welcome to STEMPal!'}
          </h2>
          <p id="tour-welcome-desc" className="tour-copy">
            Take a quick guided tour of your study workspace. It only takes a minute.
          </p>
          <div className="tour-welcome-actions">
            <button className="btn-primary tour-btn" onClick={handleStart}>Start tour</button>
            <button className="btn-secondary tour-btn" onClick={handleSkipWelcome}>Skip</button>
          </div>
        </div>
      )}

      {active && !showWelcome && (
        <>
          {!spot?.target && <div className="tour-dim" />}
          {spot?.target && (
            <div
              className="tour-spotlight"
              style={{
                top: spot.target.top,
                left: spot.target.left,
                width: spot.target.width,
                height: spot.target.height,
              }}
            />
          )}
          {currentStep && (
            <div
              className={tooltipClass}
              ref={tooltipRef}
              role="dialog"
              aria-modal="true"
              aria-labelledby="tour-step-title"
              aria-describedby="tour-step-desc"
              tabIndex={-1}
              style={tooltipStyle}
            >
              <div className="tour-step-head">
                <span className="tour-counter">{index + 1} of {total}</span>
                {currentStep.onEnter && <span className="tour-counter" aria-hidden="true">•</span>}
              </div>
              <h3 id="tour-step-title" className="tour-title">{currentStep.title}</h3>
              <p id="tour-step-desc" className="tour-copy">{currentStep.body}</p>
              <div className="tour-dots" aria-hidden="true">
                {steps.map((_, dotIndex) => (
                  <span
                    key={dotIndex}
                    className={dotIndex === index ? 'is-active' : dotIndex < index ? 'is-done' : ''}
                  />
                ))}
              </div>
              <div className="tour-actions">
                <button className="tour-text-btn" onClick={goBack} disabled={index === 0}>Back</button>
                <div className="tour-actions-right">
                  <button className="tour-text-btn" onClick={closeTour}>Skip</button>
                  <button className="btn-primary tour-btn" onClick={goNext}>
                    {index === total - 1 ? 'Finish' : 'Next'}
                  </button>
                </div>
              </div>
            </div>
          )}
        </>
      )}
    </div>,
    document.body,
  );
};

export default ProductTour;
