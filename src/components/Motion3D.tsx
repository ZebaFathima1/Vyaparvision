import { useRef, useState, useEffect, type ReactNode } from 'react';
import {
  motion,
  useMotionValue,
  useSpring,
  useTransform,
  AnimatePresence,
  useReducedMotion,
} from 'framer-motion';
import { BRAND_LOGO_SRC } from './BrandLogo';
import { cn } from '../lib/utils';

/**
 * Interactive 3D perspective tilt surface with dynamic specular light sheen.
 * GPU-accelerated via Framer Motion springs; safely disables tilt under reduced motion.
 */
interface Tilt3DProps {
  children: ReactNode;
  className?: string;
  maxTilt?: number;
  glare?: boolean;
}

export function Tilt3D({ children, className, maxTilt = 7, glare = true }: Tilt3DProps) {
  const ref = useRef<HTMLDivElement>(null);
  const prefersReduced = useReducedMotion();

  const mouseX = useMotionValue(0.5);
  const mouseY = useMotionValue(0.5);

  const springConfig = { stiffness: 180, damping: 20, mass: 0.6 };
  const rotateY = useSpring(useTransform(mouseX, [0, 1], [-maxTilt, maxTilt]), springConfig);
  const rotateX = useSpring(useTransform(mouseY, [0, 1], [maxTilt, -maxTilt]), springConfig);
  const glareX = useSpring(useTransform(mouseX, [0, 1], [0, 100]), springConfig);
  const glareY = useSpring(useTransform(mouseY, [0, 1], [0, 100]), springConfig);
  const glareBg = useTransform(
    [glareX, glareY],
    ([x, y]) =>
      `radial-gradient(360px circle at ${x}% ${y}%, rgba(216, 246, 155, 0.22), rgba(255,255,255,0.06) 38%, transparent 72%)`
  );

  const [hovered, setHovered] = useState(false);

  const handleMove = (e: React.MouseEvent<HTMLDivElement>) => {
    if (prefersReduced || !ref.current) return;
    const rect = ref.current.getBoundingClientRect();
    mouseX.set((e.clientX - rect.left) / rect.width);
    mouseY.set((e.clientY - rect.top) / rect.height);
  };

  const handleLeave = () => {
    setHovered(false);
    mouseX.set(0.5);
    mouseY.set(0.5);
  };

  return (
    <div
      ref={ref}
      onMouseMove={handleMove}
      onMouseEnter={() => setHovered(true)}
      onMouseLeave={handleLeave}
      className={cn('vv-perspective relative', className)}
    >
      <motion.div
        style={
          prefersReduced
            ? undefined
            : {
                rotateX,
                rotateY,
                transformStyle: 'preserve-3d',
              }
        }
        className="relative h-full w-full will-change-transform"
      >
        {children}
        {glare && !prefersReduced && (
          <motion.div
            aria-hidden="true"
            style={{ background: glareBg }}
            className={cn(
              'pointer-events-none absolute inset-0 rounded-[inherit] transition-opacity duration-300',
              hovered ? 'opacity-100' : 'opacity-0'
            )}
          />
        )}
      </motion.div>
    </div>
  );
}

/**
 * 3D perspective scroll-reveal card entrance — tilts gently upright from depth into crisp rest.
 */
interface Reveal3DProps {
  children: ReactNode;
  className?: string;
  delay?: number;
  immediate?: boolean;
}

export function Reveal3D({ children, className, delay = 0, immediate = false }: Reveal3DProps) {
  const prefersReduced = useReducedMotion();

  if (prefersReduced) {
    return <div className={className}>{children}</div>;
  }

  return (
    <div className={cn('vv-perspective', className)}>
      <motion.div
        initial={{ opacity: 0, y: 26, rotateX: 14, scale: 0.96 }}
        {...(immediate
          ? { animate: { opacity: 1, y: 0, rotateX: 0, scale: 1 } }
          : {
              whileInView: { opacity: 1, y: 0, rotateX: 0, scale: 1 },
              viewport: { once: true, amount: 0.15 },
            })}
        transition={{
          duration: 0.62,
          delay,
          ease: [0.22, 1, 0.36, 1],
        }}
        style={{ transformOrigin: 'center bottom' }}
        className="will-change-transform"
      >
        {children}
      </motion.div>
    </div>
  );
}

/**
 * Subtle isometric zero-gravity float ideal for 3D product & storefront illustrations.
 */
export function Floating3D({ children, className }: { children: ReactNode; className?: string }) {
  const prefersReduced = useReducedMotion();

  if (prefersReduced) {
    return <div className={className}>{children}</div>;
  }

  return (
    <motion.div
      animate={{
        y: [0, -7, 0],
        rotateX: [0, 1.4, 0],
        rotateY: [-1.4, 1.4, -1.4],
      }}
      transition={{
        duration: 6.5,
        repeat: Infinity,
        ease: 'easeInOut',
      }}
      style={{ transformStyle: 'preserve-3d' }}
      className={cn('will-change-transform', className)}
    >
      {children}
    </motion.div>
  );
}

/**
 * Sleek 3D spinning VyaparVision AI emblem cube loader for AI scans, assistant waits & splash intro.
 */
export function Brand3DCube({ size = 'md', className }: { size?: 'sm' | 'md' | 'lg'; className?: string }) {
  const dim = size === 'sm' ? 28 : size === 'lg' ? 68 : 44;
  const half = dim / 2;

  return (
    <div
      className={cn('vv-perspective inline-flex items-center justify-center shrink-0', className)}
      style={{ width: dim + 16, height: dim + 16 }}
      aria-hidden="true"
    >
      <div
        className="vv-cube-3d relative"
        style={{ width: dim, height: dim, transformStyle: 'preserve-3d' }}
      >
        {[
          `translateZ(${half}px)`,
          `rotateY(180deg) translateZ(${half}px)`,
          `rotateY(90deg) translateZ(${half}px)`,
          `rotateY(-90deg) translateZ(${half}px)`,
          `rotateX(90deg) translateZ(${half}px)`,
          `rotateX(-90deg) translateZ(${half}px)`,
        ].map((transform, idx) => (
          <div
            key={idx}
            className="absolute inset-0 overflow-hidden rounded-lg border border-[#FBBF24]/40 bg-[#0E1322] shadow-[0_0_24px_rgba(16,185,129,0.28)]"
            style={{ transform, backfaceVisibility: 'hidden' }}
          >
            <img
              src={BRAND_LOGO_SRC}
              alt=""
              className="h-full w-full object-cover scale-[1.06]"
              draggable={false}
            />
          </div>
        ))}
      </div>
    </div>
  );
}

/**
 * Lightweight, non-blocking 3D brand reveal loader that plays once per browser session (~850ms)
 * when the app opens so the user gets a smooth, tactile 3D intro without slowing down repeat navigation.
 */
const SPLASH_KEY = 'vv_3d_splash_seen';

export function BrandSplash3D() {
  const prefersReduced = useReducedMotion();
  const [visible, setVisible] = useState(() => {
    if (typeof window === 'undefined') return false;
    return window.sessionStorage.getItem(SPLASH_KEY) !== '1';
  });

  useEffect(() => {
    if (!visible) return;
    if (prefersReduced) {
      window.sessionStorage.setItem(SPLASH_KEY, '1');
      setVisible(false);
      return;
    }
    const timer = window.setTimeout(() => {
      window.sessionStorage.setItem(SPLASH_KEY, '1');
      setVisible(false);
    }, 900);
    return () => window.clearTimeout(timer);
  }, [visible, prefersReduced]);

  return (
    <AnimatePresence>
      {visible && (
        <motion.div
          key="vv-3d-splash"
          initial={{ opacity: 1 }}
          exit={{ opacity: 0, scale: 1.04 }}
          transition={{ duration: 0.42, ease: [0.22, 1, 0.36, 1] }}
          onClick={() => {
            window.sessionStorage.setItem(SPLASH_KEY, '1');
            setVisible(false);
          }}
          className="fixed inset-0 z-[100] vv-hero-surface flex flex-col items-center justify-center gap-6 text-white select-none"
          aria-label="Loading VyaparVision AI"
        >
          <motion.div
            initial={{ scale: 0.65, rotateY: -90, opacity: 0 }}
            animate={{ scale: 1, rotateY: 0, opacity: 1 }}
            transition={{ duration: 0.55, ease: [0.22, 1, 0.36, 1] }}
            className="flex flex-col items-center gap-5"
          >
            <div className="relative flex items-center justify-center">
              <div className="absolute h-36 w-36 rounded-full bg-[#3B82F6]/25 blur-2xl animate-pulse" />
              <Brand3DCube size="lg" />
            </div>
            <div className="text-center space-y-1.5">
              <p className="font-display font-extrabold text-2xl tracking-tight">
                VyaparVision<span className="text-[#FBBF24]"> AI</span>
              </p>
              <div className="h-1 w-32 mx-auto rounded-full bg-white/15 overflow-hidden">
                <motion.div
                  initial={{ x: '-100%' }}
                  animate={{ x: '0%' }}
                  transition={{ duration: 0.8, ease: [0.22, 1, 0.36, 1] }}
                  className="h-full w-full bg-gradient-to-r from-[#3B82F6] to-[#FBBF24] rounded-full"
                />
              </div>
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
