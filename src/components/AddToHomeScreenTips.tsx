import { useEffect, useState } from 'react';
import {
  CheckCircle2,
  Compass,
  Download,
  ExternalLink,
  MoreHorizontal,
  PlusSquare,
  Share,
  Smartphone,
  X,
} from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import { APPLE_SPRING, MotionSheet } from './MotionSheet';

type InstallEnvironment =
  | 'inapp'
  | 'ios_safari'
  | 'ios_other'
  | 'android_prompt'
  | 'android_other'
  | 'desktop';

type GuideTab = 'ios' | 'inapp' | 'android';

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed'; platform: string }>;
}

const DISMISS_STORAGE_KEY = 'lvshi_a2hs_dismissed_v1';

function detectStandalone(): boolean {
  if (typeof window === 'undefined') return false;
  const nav = window.navigator as Navigator & { standalone?: boolean };
  return (
    window.matchMedia?.('(display-mode: standalone)').matches ||
    Boolean(nav.standalone)
  );
}

function detectEnvironment(hasDeferredPrompt: boolean): InstallEnvironment {
  if (typeof navigator === 'undefined') return 'desktop';
  const ua = navigator.userAgent || '';
  const isMobile =
    /Android|webOS|iPhone|iPad|iPod|BlackBerry|IEMobile|Opera Mini|HarmonyOS/i.test(
      ua
    ) ||
    (navigator.maxTouchPoints > 1 && /Macintosh/i.test(ua));

  if (!isMobile) return 'desktop';

  if (/MicroMessenger|Aweme|BytedanceWebview|xhs|XiaoHongShu|QQ\//i.test(ua)) {
    return 'inapp';
  }

  const isIOS =
    /iPhone|iPad|iPod/i.test(ua) ||
    (navigator.maxTouchPoints > 1 && /Macintosh/i.test(ua));
  if (isIOS) {
    const isOtherIOSBrowser = /CriOS|EdgiOS|FxiOS|OPiOS|UCBrowser|Quark/i.test(
      ua
    );
    return isOtherIOSBrowser ? 'ios_other' : 'ios_safari';
  }

  return hasDeferredPrompt ? 'android_prompt' : 'android_other';
}

export function useAddToHomeScreen() {
  const [isStandalone, setIsStandalone] = useState<boolean>(() =>
    detectStandalone()
  );
  const [deferredPrompt, setDeferredPrompt] =
    useState<BeforeInstallPromptEvent | null>(null);
  const [dismissed, setDismissed] = useState<boolean>(() => {
    try {
      return window.localStorage.getItem(DISMISS_STORAGE_KEY) === '1';
    } catch {
      return false;
    }
  });
  const [bannerReady, setBannerReady] = useState(false);
  const [isModalOpen, setIsModalOpen] = useState(false);

  const env = detectEnvironment(Boolean(deferredPrompt));
  const isMobile = env !== 'desktop';

  useEffect(() => {
    const checkStandalone = () => setIsStandalone(detectStandalone());
    const mq = window.matchMedia?.('(display-mode: standalone)');
    mq?.addEventListener?.('change', checkStandalone);

    const handleBeforeInstall = (e: Event) => {
      e.preventDefault();
      setDeferredPrompt(e as BeforeInstallPromptEvent);
    };

    const handleInstalled = () => {
      setDeferredPrompt(null);
      setIsStandalone(true);
      setBannerReady(false);
      setIsModalOpen(false);
    };

    window.addEventListener('beforeinstallprompt', handleBeforeInstall);
    window.addEventListener('appinstalled', handleInstalled);

    return () => {
      mq?.removeEventListener?.('change', checkStandalone);
      window.removeEventListener('beforeinstallprompt', handleBeforeInstall);
      window.removeEventListener('appinstalled', handleInstalled);
    };
  }, []);

  useEffect(() => {
    if (isStandalone || dismissed || !isMobile) {
      setBannerReady(false);
      return;
    }
    const timer = window.setTimeout(() => {
      setBannerReady(true);
    }, 2200);
    return () => window.clearTimeout(timer);
  }, [isStandalone, dismissed, isMobile]);

  const dismissBanner = () => {
    setDismissed(true);
    setBannerReady(false);
    try {
      window.localStorage.setItem(DISMISS_STORAGE_KEY, '1');
    } catch {
      // Ignore storage write failure in private mode
    }
  };

  const triggerNativeInstall = async () => {
    if (!deferredPrompt) {
      setIsModalOpen(true);
      return false;
    }
    try {
      await deferredPrompt.prompt();
      const choice = await deferredPrompt.userChoice;
      if (choice.outcome === 'accepted') {
        setDeferredPrompt(null);
        setBannerReady(false);
        setIsModalOpen(false);
        return true;
      }
    } catch {
      setIsModalOpen(true);
    }
    return false;
  };

  return {
    isStandalone,
    env,
    canNativeInstall: Boolean(deferredPrompt),
    showBanner: !isStandalone && !dismissed && bannerReady,
    isModalOpen,
    openModal: () => setIsModalOpen(true),
    closeModal: () => setIsModalOpen(false),
    dismissBanner,
    triggerNativeInstall,
  };
}

interface AddToHomeScreenBannerProps {
  visible: boolean;
  canNativeInstall: boolean;
  onAction: () => void;
  onDismiss: () => void;
}

export function AddToHomeScreenBanner({
  visible,
  canNativeInstall,
  onAction,
  onDismiss,
}: AddToHomeScreenBannerProps) {
  return (
    <AnimatePresence>
      {visible && (
        <div className="pointer-events-none fixed bottom-[calc(var(--sab)+72px)] left-3 right-14 sm:left-0 sm:right-0 sm:mx-auto sm:w-full max-w-[368px] z-[995]">
          <motion.div
            data-testid="a2hs-banner"
            initial={{ opacity: 0, y: 24, scale: 0.96 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 20, scale: 0.96 }}
            transition={APPLE_SPRING}
            className="pointer-events-auto apple-glass flex items-center gap-2 rounded-2xl border border-amber-400/25 px-2.5 py-2 shadow-2xl"
          >
            <img
              src="./apple-touch-icon.png"
              alt="Travel Food"
              className="h-8 w-8 shrink-0 rounded-[9px] shadow-md ring-1 ring-white/15"
            />
            <div className="min-w-0 flex-1">
              <div className="truncate text-xs font-semibold text-white">
                存到手机桌面 · Travel Food
              </div>
              <div className="truncate text-[10px] text-zinc-400">
                隐藏地址栏，像 App 一样全屏查店
              </div>
            </div>
            <button
              type="button"
              onClick={onAction}
              className="shrink-0 rounded-full bg-amber-500 px-2.5 py-1 text-[11px] font-semibold text-zinc-950 hover:bg-amber-400 active:scale-[0.98] transition cursor-pointer"
            >
              {canNativeInstall ? '一键安装' : '看教程'}
            </button>
            <button
              type="button"
              onClick={onDismiss}
              aria-label="暂不添加到主屏幕"
              className="shrink-0 rounded-full p-1 text-zinc-400 hover:bg-white/10 hover:text-white transition cursor-pointer"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </motion.div>
        </div>
      )}
    </AnimatePresence>
  );
}

interface AddToHomeScreenModalProps {
  isOpen: boolean;
  env: InstallEnvironment;
  canNativeInstall: boolean;
  onNativeInstall: () => void;
  onClose: () => void;
  onDismissForever: () => void;
}

function getDefaultTab(env: InstallEnvironment): GuideTab {
  if (env === 'inapp') return 'inapp';
  if (env === 'android_prompt' || env === 'android_other') return 'android';
  return 'ios';
}

export function AddToHomeScreenModal({
  isOpen,
  env,
  canNativeInstall,
  onNativeInstall,
  onClose,
  onDismissForever,
}: AddToHomeScreenModalProps) {
  const [activeTab, setActiveTab] = useState<GuideTab>(() =>
    getDefaultTab(env)
  );

  useEffect(() => {
    if (isOpen) {
      setActiveTab(getDefaultTab(env));
    }
  }, [isOpen, env]);

  return (
    <MotionSheet
      isOpen={isOpen}
      onClose={onClose}
      zIndexClassName="z-[1350]"
      maxWidthClassName="max-w-md"
      maxHeightClassName="max-h-[86vh]"
      overlayClassName="pt-[calc(var(--sat)+16px)] pb-[calc(var(--sab)+16px)]"
      bodyClassName="px-5 py-4 space-y-4"
      testId="a2hs-modal"
      ariaLabel="添加到手机主屏幕"
      header={
        <div className="flex items-center justify-between border-b border-white/8 px-5 py-3">
          <div className="flex items-center gap-2">
            <Smartphone className="h-4 w-4 text-amber-400" />
            <h2 className="text-sm font-semibold text-white">
              添加到手机主屏幕
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="关闭桌面添加指引"
            className="rounded-full p-1.5 text-zinc-400 hover:bg-white/10 hover:text-white transition cursor-pointer"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      }
      footer={
        <div className="flex items-center justify-between gap-2 border-t border-white/8 px-5 py-3">
          <button
            type="button"
            onClick={() => {
              onDismissForever();
              onClose();
            }}
            className="text-[11px] text-zinc-400 hover:text-zinc-200 transition cursor-pointer"
          >
            不再自动提醒
          </button>
          <button
            type="button"
            onClick={onClose}
            className="rounded-full bg-white px-4 py-1.5 text-xs font-semibold text-zinc-950 hover:bg-zinc-200 transition cursor-pointer"
          >
            我知道了
          </button>
        </div>
      }
    >
      {/* App Preview Tile */}
          <div className="flex items-center gap-4 rounded-2xl border border-white/10 bg-white/[0.04] p-3.5">
            <div className="flex flex-col items-center gap-1 shrink-0">
              <img
                src="./apple-touch-icon.png"
                alt="Travel Food 桌面图标"
                className="h-14 w-14 rounded-[14px] shadow-xl ring-1 ring-white/20"
              />
              <span className="text-[10px] font-medium text-zinc-200">
                Travel Food
              </span>
            </div>
            <div className="min-w-0 space-y-1">
              <div className="text-xs font-semibold text-white">
                桌面独立全屏启动
              </div>
              <p className="text-[11px] leading-relaxed text-zinc-400">
                无需下载安装 App，保存到主屏幕后桌面显示为{' '}
                <span className="font-semibold text-amber-300">Travel Food</span>
                ，直接全屏浏览 140+ 城市美食地图。
              </p>
            </div>
          </div>

          {/* Environment Tabs */}
          <div className="flex items-center gap-1 rounded-full border border-white/8 bg-white/5 p-1">
            {(
              [
                { id: 'ios', label: 'iPhone Safari' },
                { id: 'inapp', label: '微信 / 抖音内' },
                { id: 'android', label: '安卓 / 鸿蒙' },
              ] as { id: GuideTab; label: string }[]
            ).map((tab) => {
              const active = activeTab === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setActiveTab(tab.id)}
                  className={`flex-1 rounded-full py-1.5 text-[11px] font-medium transition cursor-pointer ${
                    active
                      ? 'bg-white text-zinc-950 font-semibold shadow-sm'
                      : 'text-zinc-400 hover:text-zinc-200'
                  }`}
                >
                  {tab.label}
                </button>
              );
            })}
          </div>

          {activeTab === 'inapp' && (
            <div className="space-y-2.5 rounded-2xl border border-amber-400/25 bg-amber-500/8 p-3.5 text-xs text-zinc-200">
              <div className="flex items-center gap-1.5 font-semibold text-amber-300">
                <ExternalLink className="h-3.5 w-3.5" />
                <span>微信 / 抖音 / 小红书需先跳出内置浏览器</span>
              </div>
              <ol className="space-y-2 text-[11px] leading-relaxed text-zinc-300">
                <li className="flex items-start gap-2">
                  <span className="mt-0.5 flex h-4 w-4 shrink-0 items-center justify-center rounded-full bg-white/12 text-[10px] font-bold text-white">
                    1
                  </span>
                  <span>
                    点击屏幕右上角{' '}
                    <MoreHorizontal className="inline h-3.5 w-3.5 text-amber-300" />{' '}
                    菜单按钮。
                  </span>
                </li>
                <li className="flex items-start gap-2">
                  <span className="mt-0.5 flex h-4 w-4 shrink-0 items-center justify-center rounded-full bg-white/12 text-[10px] font-bold text-white">
                    2
                  </span>
                  <span>
                    选择{' '}
                    <strong className="text-white">
                      「在默认浏览器打开」
                    </strong>{' '}
                    或{' '}
                    <strong className="text-white">「在 Safari 中打开」</strong>
                    。
                  </span>
                </li>
                <li className="flex items-start gap-2">
                  <span className="mt-0.5 flex h-4 w-4 shrink-0 items-center justify-center rounded-full bg-white/12 text-[10px] font-bold text-white">
                    3
                  </span>
                  <span>跳转打开后，按对应手机步骤添加到主屏幕即可。</span>
                </li>
              </ol>
            </div>
          )}

          {activeTab === 'ios' && (
            <div className="space-y-2.5 rounded-2xl border border-white/10 bg-white/[0.04] p-3.5 text-xs text-zinc-200">
              {env === 'ios_other' && (
                <div className="rounded-xl border border-amber-400/25 bg-amber-500/10 px-2.5 py-2 text-[11px] text-amber-200">
                  提示：检测到你当前用的是非 Safari 浏览器，建议使用 iPhone 自带{' '}
                  <Compass className="inline h-3 w-3" /> Safari 打开本页，桌面启动体验最完整。
                </div>
              )}
              <ol className="space-y-2.5 text-[11px] leading-relaxed text-zinc-300">
                <li className="flex items-start gap-2.5">
                  <span className="mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-amber-500/20 text-[10px] font-bold text-amber-300">
                    1
                  </span>
                  <span>
                    在 Safari 底部工具栏点击中间的{' '}
                    <strong className="inline-flex items-center gap-0.5 text-white">
                      <Share className="h-3.5 w-3.5 text-sky-400" /> 分享图标
                    </strong>
                    （方框向上箭头）。
                  </span>
                </li>
                <li className="flex items-start gap-2.5">
                  <span className="mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-amber-500/20 text-[10px] font-bold text-amber-300">
                    2
                  </span>
                  <span>
                    向上滑动弹出菜单，选择{' '}
                    <strong className="inline-flex items-center gap-0.5 text-white">
                      <PlusSquare className="h-3.5 w-3.5 text-amber-300" />{' '}
                      添加到主屏幕
                    </strong>
                    。
                  </span>
                </li>
                <li className="flex items-start gap-2.5">
                  <span className="mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-amber-500/20 text-[10px] font-bold text-amber-300">
                    3
                  </span>
                  <span>
                    确认图标名称为{' '}
                    <strong className="text-white">Travel Food</strong>，点击右上角{' '}
                    <strong className="text-amber-300">「添加」</strong> 即可。
                  </span>
                </li>
              </ol>
              <div className="rounded-xl bg-black/25 px-3 py-2 text-[10px] leading-relaxed text-zinc-400">
                如之前添加过旧书签出现图标未更新或顶部遮挡，删除桌面旧图标后从 Safari 重新添加一次即可刷新。
              </div>
            </div>
          )}

          {activeTab === 'android' && (
            <div className="space-y-3 rounded-2xl border border-white/10 bg-white/[0.04] p-3.5 text-xs text-zinc-200">
              {canNativeInstall && (
                <button
                  type="button"
                  onClick={onNativeInstall}
                  className="flex w-full items-center justify-center gap-2 rounded-xl bg-amber-500 py-2.5 text-xs font-semibold text-zinc-950 shadow-lg shadow-amber-500/20 hover:bg-amber-400 transition cursor-pointer"
                >
                  <Download className="h-4 w-4" />
                  <span>一键安装 Travel Food 到桌面</span>
                </button>
              )}
              <ol className="space-y-2 text-[11px] leading-relaxed text-zinc-300">
                <li className="flex items-start gap-2">
                  <span className="mt-0.5 flex h-4 w-4 shrink-0 items-center justify-center rounded-full bg-white/12 text-[10px] font-bold text-white">
                    1
                  </span>
                  <span>
                    在 Chrome / Edge / 手机自带浏览器点击右上或底部菜单按钮（
                    <MoreHorizontal className="inline h-3.5 w-3.5" /> 或 ≡）。
                  </span>
                </li>
                <li className="flex items-start gap-2">
                  <span className="mt-0.5 flex h-4 w-4 shrink-0 items-center justify-center rounded-full bg-white/12 text-[10px] font-bold text-white">
                    2
                  </span>
                  <span>
                    选择{' '}
                    <strong className="text-white">
                      「安装应用」 / 「添加到主屏幕 / 桌面」
                    </strong>
                    ，确认名称为{' '}
                    <strong className="text-white">Travel Food</strong>。
                  </span>
                </li>
              </ol>
              <div className="flex items-center gap-1.5 text-[10px] text-emerald-300/90">
                <CheckCircle2 className="h-3.5 w-3.5 shrink-0" />
                <span>从桌面图标进入后，本提示会自动隐藏。</span>
              </div>
            </div>
          )}
    </MotionSheet>
  );
}
