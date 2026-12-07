import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type PointerEvent as ReactPointerEvent,
  type ReactNode,
  type RefObject,
} from 'react';
import {
  AnimatePresence,
  animate,
  motion,
  useMotionValue,
  useTransform,
  type MotionValue,
} from 'motion/react';

export const APPLE_SPRING = {
  type: 'spring' as const,
  stiffness: 360,
  damping: 32,
  mass: 0.8,
};

export function useIsMobile(breakpointPx = 768): boolean {
  const [isMobile, setIsMobile] = useState<boolean>(() => {
    if (typeof window === 'undefined') return false;
    return window.innerWidth < breakpointPx;
  });

  useEffect(() => {
    if (typeof window === 'undefined' || !window.matchMedia) return;
    const mq = window.matchMedia(`(max-width: ${breakpointPx - 1}px)`);
    const update = () => setIsMobile(mq.matches);
    update();
    mq.addEventListener?.('change', update);
    return () => mq.removeEventListener?.('change', update);
  }, [breakpointPx]);

  return isMobile;
}

const INTERACTIVE_SELECTOR =
  'button, a, input, select, textarea, label, [role="button"], [data-no-drag]';

function isInteractiveElement(target: EventTarget | null): boolean {
  if (!(target instanceof Element)) return false;
  return Boolean(target.closest(INTERACTIVE_SELECTOR));
}

function hasScrolledInnerContainer(
  target: EventTarget | null,
  boundary: HTMLElement | null
): boolean {
  if (!(target instanceof HTMLElement)) return false;
  let el: HTMLElement | null = target;
  while (el) {
    if (el.scrollHeight > el.clientHeight + 1 && el.scrollTop > 0) {
      return true;
    }
    if (el === boundary) break;
    el = el.parentElement;
  }
  return false;
}

function applyRubberBand(dy: number): number {
  if (dy <= 0) return 0;
  return dy <= 150 ? dy : 150 + (dy - 150) * 0.45;
}

interface UseSwipeToDismissOptions {
  enabled?: boolean;
  isOpen: boolean;
  onDismiss: () => void;
  scrollRef: RefObject<HTMLElement | null>;
}

interface SwipeSession {
  active: boolean;
  engaged: boolean;
  rejected: boolean;
  fromHeader: boolean;
  startX: number;
  startY: number;
  lastY: number;
  lastTime: number;
  velocityY: number;
}

const INITIAL_SESSION: SwipeSession = {
  active: false,
  engaged: false,
  rejected: false,
  fromHeader: false,
  startX: 0,
  startY: 0,
  lastY: 0,
  lastTime: 0,
  velocityY: 0,
};

export function useSwipeToDismiss({
  enabled = true,
  isOpen,
  onDismiss,
  scrollRef,
}: UseSwipeToDismissOptions): {
  y: MotionValue<number>;
  handleHeaderPointerDown: (e: ReactPointerEvent<HTMLElement>) => void;
} {
  const y = useMotionValue(0);
  const onDismissRef = useRef(onDismiss);
  onDismissRef.current = onDismiss;

  const sessionRef = useRef<SwipeSession>({ ...INITIAL_SESSION });

  useEffect(() => {
    if (isOpen) {
      y.set(0);
      sessionRef.current = { ...INITIAL_SESSION };
    }
  }, [isOpen, y]);

  const finishDrag = useCallback(() => {
    const s = sessionRef.current;
    const wasEngaged = s.engaged;
    const stale = performance.now() - s.lastTime > 100;
    const velocityY = stale ? 0 : s.velocityY;
    const offsetY = y.get();
    sessionRef.current = { ...INITIAL_SESSION };

    if (!wasEngaged) return;

    if (offsetY > 90 || velocityY > 420) {
      onDismissRef.current();
    } else {
      animate(y, 0, APPLE_SPRING);
    }
  }, [y]);

  const updateVelocity = useCallback((clientY: number) => {
    const s = sessionRef.current;
    const now = performance.now();
    const dt = now - s.lastTime;
    if (dt > 0) {
      const instantV = ((clientY - s.lastY) / dt) * 1000;
      s.velocityY = s.velocityY * 0.35 + instantV * 0.65;
    }
    s.lastY = clientY;
    s.lastTime = now;
  }, []);

  // Header / Grabber drag via Pointer Events (supports both mouse and touch)
  const handleHeaderPointerDown = useCallback(
    (e: ReactPointerEvent<HTMLElement>) => {
      if (!enabled || !isOpen) return;
      if (e.pointerType === 'mouse' && e.button !== 0) return;
      if (isInteractiveElement(e.target)) return;

      const now = performance.now();
      sessionRef.current = {
        active: true,
        engaged: false,
        rejected: false,
        fromHeader: true,
        startX: e.clientX,
        startY: e.clientY,
        lastY: e.clientY,
        lastTime: now,
        velocityY: 0,
      };

      const handlePointerMove = (moveEvent: PointerEvent) => {
        const s = sessionRef.current;
        if (!s.active || s.rejected || !s.fromHeader) return;

        const dx = moveEvent.clientX - s.startX;
        const dy = moveEvent.clientY - s.startY;

        if (!s.engaged) {
          if (Math.abs(dx) < 4 && Math.abs(dy) < 4) return;
          if (dy > 0 && Math.abs(dy) >= Math.abs(dx)) {
            s.engaged = true;
          } else {
            s.rejected = true;
            return;
          }
        }

        y.set(applyRubberBand(dy));
        updateVelocity(moveEvent.clientY);
      };

      const handlePointerUp = () => {
        window.removeEventListener('pointermove', handlePointerMove);
        window.removeEventListener('pointerup', handlePointerUp);
        window.removeEventListener('pointercancel', handlePointerUp);
        finishDrag();
      };

      window.addEventListener('pointermove', handlePointerMove);
      window.addEventListener('pointerup', handlePointerUp);
      window.addEventListener('pointercancel', handlePointerUp);
    },
    [enabled, finishDrag, isOpen, updateVelocity, y]
  );

  // Scrollable body pull-down via Touch Events (only when scrollTop <= 0 and moving strictly down)
  useEffect(() => {
    const scrollEl = scrollRef.current;
    if (!scrollEl || !enabled || !isOpen) return;

    const handleTouchStart = (e: TouchEvent) => {
      if (e.touches.length !== 1) return;
      if (isInteractiveElement(e.target)) return;
      if (scrollEl.scrollTop > 0) return;
      if (hasScrolledInnerContainer(e.target, scrollEl)) return;

      const t = e.touches[0];
      sessionRef.current = {
        active: true,
        engaged: false,
        rejected: false,
        fromHeader: false,
        startX: t.clientX,
        startY: t.clientY,
        lastY: t.clientY,
        lastTime: performance.now(),
        velocityY: 0,
      };
    };

    const handleTouchMove = (e: TouchEvent) => {
      const s = sessionRef.current;
      if (!s.active || s.rejected || s.fromHeader || e.touches.length !== 1) {
        return;
      }
      const t = e.touches[0];
      const dx = t.clientX - s.startX;
      const dy = t.clientY - s.startY;

      if (!s.engaged) {
        if (Math.abs(dx) < 6 && Math.abs(dy) < 6) return;
        if (
          scrollEl.scrollTop <= 0 &&
          dy > 0 &&
          Math.abs(dy) > Math.abs(dx)
        ) {
          s.engaged = true;
        } else {
          s.rejected = true;
          return;
        }
      }

      if (e.cancelable) e.preventDefault();
      y.set(applyRubberBand(dy));
      updateVelocity(t.clientY);
    };

    const handleTouchEnd = () => {
      if (sessionRef.current.active && !sessionRef.current.fromHeader) {
        finishDrag();
      }
    };

    scrollEl.addEventListener('touchstart', handleTouchStart, { passive: true });
    scrollEl.addEventListener('touchmove', handleTouchMove, { passive: false });
    scrollEl.addEventListener('touchend', handleTouchEnd, { passive: true });
    scrollEl.addEventListener('touchcancel', handleTouchEnd, { passive: true });

    return () => {
      scrollEl.removeEventListener('touchstart', handleTouchStart);
      scrollEl.removeEventListener('touchmove', handleTouchMove);
      scrollEl.removeEventListener('touchend', handleTouchEnd);
      scrollEl.removeEventListener('touchcancel', handleTouchEnd);
    };
  }, [enabled, finishDrag, isOpen, scrollRef, updateVelocity, y]);

  return { y, handleHeaderPointerDown };
}

interface MotionSheetProps {
  isOpen: boolean;
  onClose: () => void;
  header?: ReactNode;
  footer?: ReactNode;
  children: ReactNode;
  maxWidthClassName?: string;
  maxHeightClassName?: string;
  zIndexClassName?: string;
  overlayClassName?: string;
  bodyClassName?: string;
  testId?: string;
  ariaLabel?: string;
}

export function MotionSheet({
  isOpen,
  onClose,
  header,
  footer,
  children,
  maxWidthClassName = 'max-w-2xl',
  maxHeightClassName = 'max-h-[90vh]',
  zIndexClassName = 'z-[1200]',
  overlayClassName = '',
  bodyClassName = 'p-5',
  testId,
  ariaLabel,
}: MotionSheetProps) {
  const isMobile = useIsMobile(640);
  const scrollRef = useRef<HTMLDivElement>(null);

  const { y, handleHeaderPointerDown } = useSwipeToDismiss({
    enabled: true,
    isOpen,
    onDismiss: onClose,
    scrollRef,
  });

  const backdropOpacity = useTransform(y, [0, 280], [1, 0.15]);

  useEffect(() => {
    if (!isOpen) return;
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [isOpen, onClose]);

  return (
    <AnimatePresence>
      {isOpen && (
        <motion.div
          key="motion-sheet-overlay"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.18 }}
          className={`fixed inset-0 ${zIndexClassName} flex items-end sm:items-center justify-center p-2.5 pb-[calc(var(--sab)+10px)] sm:p-5 ${overlayClassName}`}
        >
          <motion.div
            aria-hidden="true"
            onClick={onClose}
            style={{ opacity: backdropOpacity }}
            className="absolute inset-0 bg-black/65 backdrop-blur-sm"
          />

          <motion.div
            initial={
              isMobile
                ? { y: '100%' }
                : { opacity: 0, scale: 0.96, y: 18 }
            }
            animate={
              isMobile ? { y: 0 } : { opacity: 1, scale: 1, y: 0 }
            }
            exit={
              isMobile
                ? { y: '100%' }
                : { opacity: 0, scale: 0.96, y: 18 }
            }
            transition={APPLE_SPRING}
            className={`relative w-full ${maxWidthClassName} flex flex-col`}
          >
            <motion.div
              role="dialog"
              aria-modal="true"
              aria-label={ariaLabel}
              data-testid={testId}
              style={{ y }}
              className={`apple-glass flex ${maxHeightClassName} w-full flex-col rounded-[26px] sm:rounded-[28px] overflow-hidden shadow-2xl`}
            >
              <div
                onPointerDown={handleHeaderPointerDown}
                className="shrink-0 select-none touch-none cursor-grab active:cursor-grabbing"
              >
                <div className="flex justify-center pt-2.5 pb-1">
                  <div className="h-1 w-10 rounded-full bg-white/25" />
                </div>
                {header}
              </div>

              <div
                ref={scrollRef}
                data-testid={testId ? `${testId}-body` : undefined}
                className={`thin-scroll flex-1 overflow-y-auto overflow-x-hidden ${bodyClassName}`}
              >
                {children}
              </div>

              {footer && <div className="shrink-0">{footer}</div>}
            </motion.div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
