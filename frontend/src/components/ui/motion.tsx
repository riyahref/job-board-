import React, { useEffect, useLayoutEffect, useRef, useState } from 'react';

/** Movement is an extra: none where the person asked for less of it, or where the browser cannot watch the page. */
export const canAnimate = () =>
  typeof window.matchMedia === 'function'
  && !window.matchMedia('(prefers-reduced-motion: reduce)').matches
  && typeof IntersectionObserver === 'function';

/**
 * Parts of a page marked `data-reveal` rise into place the first time they are scrolled to.
 * Put the returned ref on the page. Without it, or without movement, everything is simply there.
 */
export function useScrollReveal<T extends HTMLElement>() {
  const root = useRef<T>(null);
  useLayoutEffect(() => {
    const page = root.current;
    if (!page || !canAnimate()) return undefined;
    const show = (el: Element) => el.setAttribute('data-shown', '');
    const observer = new IntersectionObserver((entries) => {
      entries.forEach(({ isIntersecting, target, boundingClientRect }) => {
        // What the reader has already jumped past does not wait for them.
        if (!isIntersecting && boundingClientRect.bottom > 0) return;
        show(target);
        observer.unobserve(target);
      });
    }, { threshold: 0.12, rootMargin: '0px 0px -6% 0px' });
    page.setAttribute('data-motion', '');
    page.querySelectorAll('[data-reveal]').forEach((el) => observer.observe(el));
    return () => observer.disconnect();
  }, []);
  return root;
}

/** Whether an element is on the screen now. */
export function useOnScreen<T extends HTMLElement>() {
  const ref = useRef<T>(null);
  const [isOn, setIsOn] = useState(false);
  useEffect(() => {
    if (!ref.current || typeof IntersectionObserver !== 'function') return undefined;
    const observer = new IntersectionObserver(([entry]) => setIsOn(entry.isIntersecting), { threshold: 0.35 });
    observer.observe(ref.current);
    return () => observer.disconnect();
  }, []);
  return [ref, isOn] as const;
}

const COUNT_MS = 900;

/** A whole number that counts up to its value once. */
export const CountUp: React.FC<{ value: number }> = ({ value }) => {
  const [shown, setShown] = useState(() => (canAnimate() ? 0 : value));
  const from = useRef(shown);
  useEffect(() => {
    if (!canAnimate() || from.current === value) {
      from.current = value;
      setShown(value);
      return undefined;
    }
    const first = from.current;
    let started = 0;
    let frame = requestAnimationFrame(function step(now) {
      started ||= now;
      const t = Math.min(1, (now - started) / COUNT_MS);
      from.current = Math.round(first + (value - first) * (1 - (1 - t) ** 3));
      setShown(from.current);
      if (t < 1) frame = requestAnimationFrame(step);
    });
    return () => cancelAnimationFrame(frame);
  }, [value]);
  return <>{shown}</>;
};

/**
 * One surface that slides to the chosen item of a group. The style sheet draws it from --marker-*;
 * until it has been measured, the chosen item keeps its own surface.
 */
export function useMarker<T extends HTMLElement>(selector: string, chosen: string) {
  const group = useRef<T>(null);
  useLayoutEffect(() => {
    const box = group.current;
    if (!box) return undefined;
    const measure = () => {
      const item = box.querySelector<HTMLElement>(selector);
      if (!item?.offsetWidth) {
        box.removeAttribute('data-marker');
        return;
      }
      box.style.setProperty('--marker-x', `${item.offsetLeft}px`);
      box.style.setProperty('--marker-y', `${item.offsetTop}px`);
      box.style.setProperty('--marker-w', `${item.offsetWidth}px`);
      box.style.setProperty('--marker-h', `${item.offsetHeight}px`);
      box.setAttribute('data-marker', '');
    };
    measure();
    if (typeof ResizeObserver !== 'function') return undefined;
    const observer = new ResizeObserver(measure);
    observer.observe(box);
    return () => observer.disconnect();
  }, [selector, chosen]);
  return group;
}

/** The part of the lens that is filled, around a score out of 100. */
export const RingArc: React.FC<{ value: number }> = ({ value }) => (
  <svg className="ring-arc" viewBox="0 0 100 100" aria-hidden="true">
    <circle cx="50" cy="50" r="48" pathLength={100} />
    <circle cx="50" cy="50" r="48" pathLength={100} strokeDasharray={`${Math.max(0, Math.min(100, value))} 100`} />
  </svg>
);
