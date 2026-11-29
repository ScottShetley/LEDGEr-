import React, { useState, useEffect } from 'react';
import {
  ArrowLeft,
  Ship,
  Sparkles,
  ShieldCheck,
  Camera,
  Layers,
  Compass,
  Fish,
  Waves,
  Award,
  Zap,
  BookOpen,
  Info,
  Satellite,
  MapPin,
  Download,
  CheckCircle2,
  CheckCircle,
  RefreshCw,
  Database,
  Share2,
  FileSpreadsheet,
  ChevronRight,
  ExternalLink,
  FlaskConical,
  Smartphone,
  WifiOff,
  Copy,
  Check,
  Mail,
  AlertTriangle,
  Radio,
  Sliders,
  Send,
  BarChart3,
  Thermometer,
  Flame,
  Gauge,
  Anchor,
  TrendingDown,
  TrendingUp,
  Clock,
  Cloud,
  Crosshair,
} from 'lucide-react';
import { LogoGraphic } from './LogoGraphic';

interface AboutModalProps {
  isOpen: boolean;
  onClose: () => void;
  initialTab?: 'guide' | 'beta' | 'privacy' | 'info';
  initialSection?: string;
}

export const AboutModal: React.FC<AboutModalProps> = ({
  isOpen,
  onClose,
  initialTab = 'guide',
  initialSection,
}) => {
  const [activeTab, setActiveTab] = useState<'guide' | 'beta' | 'privacy' | 'info'>(initialTab);
  const [copiedInvite, setCopiedInvite] = useState(false);
  const [copiedPrivacyUrl, setCopiedPrivacyUrl] = useState(false);

  useEffect(() => {
    if (initialTab) {
      setActiveTab(initialTab);
    }
  }, [initialTab, isOpen]);

  useEffect(() => {
    if (isOpen && initialSection) {
      const timer = setTimeout(() => {
        const el = document.getElementById(initialSection);
        if (el) {
          el.scrollIntoView({ behavior: 'smooth', block: 'start' });
        }
      }, 150);
      return () => clearTimeout(timer);
    }
  }, [isOpen, initialSection, activeTab]);

  const handleCopyPrivacyUrl = () => {
    const url = `${window.location.origin}/privacy`;
    navigator.clipboard.writeText(url);
    setCopiedPrivacyUrl(true);
    setTimeout(() => setCopiedPrivacyUrl(false), 3000);
  };

  const handleCopyInvite = () => {
    const appUrl = window.location.origin;
    const inviteText = `🎣 Hey! I'm testing my freshwater river catch ledger app, LEDGEr (by BIGGUY_littleboat).

I'd love your feedback on the water! Here is how to install it in 10 seconds:

1. Tap this link in Safari (iPhone) or Chrome (Android):
${appUrl}

2. Tap Share (or 3-dots Menu) -> "Add to Home Screen". This installs it as a full-screen app.

3. Allow Location & Camera permissions (needed to stamp GPS coordinates, read photo EXIF GPS, & stream USGS river flow).

Try banking a 50-mile offline map, toggling the Catch Heat Map, testing Photo EXIF GPS / Map Pin Picker, or checking Today's Tactical Gameplan, and let me know how it works!`;

    navigator.clipboard.writeText(inviteText);
    setCopiedInvite(true);
    setTimeout(() => setCopiedInvite(false), 3000);
  };

  const handleEmailFeedback = () => {
    const isIos = /iPad|iPhone|iPod/.test(navigator.userAgent);
    const isAndroid = /Android/.test(navigator.userAgent);
    const deviceType = isIos ? 'iPhone / iOS' : isAndroid ? 'Android Phone' : 'Desktop / Other';

    const subject = encodeURIComponent('LEDGEr Beta Feedback (v2.7.0)');
    const body = encodeURIComponent(
`Hi David,

Here is my field test feedback on LEDGEr:

[Device]: ${deviceType}
[River / Body of Water]: 
[Cell Service Quality]: (Strong LTE / Weak 1-Bar / 0 Bars / Airplane Mode)

1. Live GPS, Photo EXIF GPS & Map Pin Picker:
- Did coordinates lock accurately, and did "Pick on Map" / "Move Pin on Map" / Photo GPS detection work smoothly?
Answer: 

2. Catch Logging Speed & Inline Editing:
- Did the 10-second catch logger and full catch editing (identity, setup, notes, photo replace/rotate) work smoothly on deck?
Answer: 

3. Catch GPS Heat Map & 50-Mile Offline Satellite Maps:
- Did the thermal heat map overlay and pre-banked 50-mile tiles display clearly in dead zones?
Answer: 

4. Tactical Pattern Analytics & Today's Gameplan:
- Did the USGS streamflow (CFS), barometric/lunar guides, and "What Should I Run Today?" setups match your river conditions?
Answer: 

5. Google Cloud Cross-Device Sync & Offline Storage:
- Did catches and photos save cleanly offline in IndexedDB and sync across devices when back online?
Answer: 

6. Trophy Baseball Card Studio & Showcase Theater:
- How did the 100% uncropped photo fit, 90° rotate, deck swipe, AI scouting quote, and 2-card PNG export work for you?
Answer: 

7. Suggestions, Issues, or Bugs:
- 
`
    );
    window.location.href = `mailto:DavidScottShetley@gmail.com?subject=${subject}&body=${body}`;
  };

  if (!isOpen) return null;

  return (
    <div
      id="about-ledger-modal"
      className="fixed inset-0 z-50 bg-slate-950/95 backdrop-blur-md flex flex-col overflow-y-auto font-sans text-slate-200"
      role="dialog"
      aria-modal="true"
    >
      {/* Top Sticky Navigation Header */}
      <div className="sticky top-0 z-20 bg-slate-950/95 border-b border-slate-800 px-3 sm:px-6 py-3 flex items-center justify-between gap-2">
        <button
          type="button"
          onClick={onClose}
          id="about-back-button"
          className="flex items-center space-x-2 px-3 py-1.5 bg-slate-900 hover:bg-slate-800 text-slate-200 border border-slate-700 rounded-lg text-xs font-bold transition-colors cursor-pointer shrink-0"
        >
          <ArrowLeft className="w-4 h-4 text-orange-400" />
          <span>Back to Console</span>
        </button>

        {/* Tab Toggle Switch */}
        <div className="flex items-center p-1 bg-slate-900 border border-slate-800 rounded-xl overflow-x-auto max-w-full">
          <button
            type="button"
            onClick={() => setActiveTab('guide')}
            className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-mono font-bold transition whitespace-nowrap cursor-pointer ${
              activeTab === 'guide'
                ? 'bg-orange-500 text-slate-950 shadow-md font-black'
                : 'text-slate-400 hover:text-white'
            }`}
          >
            <BookOpen className="w-3.5 h-3.5" />
            <span>HOW-TO GUIDE</span>
          </button>
          <button
            type="button"
            id="tab-beta-guide-btn"
            onClick={() => setActiveTab('beta')}
            className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-mono font-bold transition whitespace-nowrap cursor-pointer ${
              activeTab === 'beta'
                ? 'bg-amber-500 text-slate-950 shadow-md font-black'
                : 'text-amber-400/90 hover:text-amber-300'
            }`}
          >
            <FlaskConical className="w-3.5 h-3.5 text-amber-300" />
            <span>BETA TESTER GUIDE</span>
          </button>
          <button
            type="button"
            id="tab-privacy-btn"
            onClick={() => setActiveTab('privacy')}
            className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-mono font-bold transition whitespace-nowrap cursor-pointer ${
              activeTab === 'privacy'
                ? 'bg-emerald-500 text-slate-950 shadow-md font-black'
                : 'text-emerald-400/90 hover:text-emerald-300'
            }`}
          >
            <ShieldCheck className="w-3.5 h-3.5 text-emerald-300" />
            <span>PRIVACY & DATA SAFETY</span>
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('info')}
            className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-mono font-bold transition whitespace-nowrap cursor-pointer ${
              activeTab === 'info'
                ? 'bg-orange-500 text-slate-950 shadow-md font-black'
                : 'text-slate-400 hover:text-white'
            }`}
          >
            <Info className="w-3.5 h-3.5" />
            <span>APP INFO & SPECS</span>
          </button>
        </div>
      </div>

      {/* Main Content Area */}
      <div className="flex-1 max-w-3xl w-full mx-auto px-4 py-6 sm:py-8 space-y-6">
        
        {/* Brand Banner */}
        <div className="text-center space-y-3 pt-2">
          <div className="inline-flex items-center justify-center p-3 bg-gradient-to-br from-orange-500/20 via-amber-600/20 to-slate-900 border border-orange-500/40 rounded-2xl shadow-xl">
            <LogoGraphic size="lg" />
          </div>

          <div className="space-y-1">
            <div className="flex items-center justify-center space-x-2">
              <h1 className="text-2xl sm:text-3xl font-black tracking-tight text-white font-mono">
                <span>LEDGE</span>
                <span className="text-orange-500">r</span>
              </h1>
              <span className="text-[10px] font-mono font-bold bg-orange-500/20 text-orange-400 border border-orange-500/30 px-2 py-0.5 rounded-full">
                v2.7.0
              </span>
            </div>

            <p className="text-xs sm:text-sm font-semibold tracking-wide text-slate-400 font-mono uppercase">
              by <span className="text-orange-400 font-bold">BIGGUY_littleboat</span>
            </p>

            <p className="text-xs sm:text-sm text-slate-300 font-medium max-w-lg mx-auto italic">
              "The straightforward freshwater catch log from the deck of a small boat."
            </p>
          </div>
        </div>

        {/* TAB 1: HOW-TO FIELD MANUAL */}
        {activeTab === 'guide' && (
          <div className="space-y-6 animate-in fade-in duration-150">
            
            <div className="p-4 rounded-xl bg-orange-950/30 border border-orange-500/30 flex items-start gap-3">
              <Compass className="w-5 h-5 text-orange-400 shrink-0 mt-0.5" />
              <div className="space-y-1">
                <h2 className="text-sm font-bold text-orange-300 font-mono">
                  ANGLER'S DECK FIELD MANUAL
                </h2>
                <p className="text-xs text-slate-300 leading-relaxed">
                  Quick operational instructions for navigating rivers with zero cell service, rapid catch logging with Photo EXIF GPS &amp; Map Pin Picker, thermal heat maps, private cloud sync, tactical gameplans, and 3D trophy cards.
                </p>
              </div>
            </div>

            {/* Guide Section 1: 50-Mile Offline Map Banking */}
            <div className="p-5 rounded-2xl bg-slate-900/90 border border-slate-800 space-y-4 shadow-lg">
              <div className="flex items-center gap-3">
                <div className="p-2 bg-cyan-500/20 text-cyan-400 rounded-xl border border-cyan-500/30">
                  <Satellite className="w-5 h-5" />
                </div>
                <div>
                  <span className="text-[10px] font-mono font-bold uppercase tracking-wider text-cyan-400 block">
                    Step-by-Step 01
                  </span>
                  <h3 className="text-base font-bold text-white font-mono">
                    50-Mile Offline Satellite Map Banking
                  </h3>
                </div>
              </div>

              <p className="text-xs sm:text-sm text-slate-300 leading-relaxed">
                When motoring down remote river pools or winding bluffs with <strong>0 cellular reception</strong>, pre-cached satellite maps continue rendering smoothly on your device.
              </p>

              <div className="space-y-2.5 text-xs">
                <div className="p-3 rounded-xl bg-slate-950 border border-slate-800/80 space-y-1">
                  <div className="flex items-center gap-2 font-bold text-cyan-300 font-mono">
                    <span className="w-5 h-5 rounded-full bg-cyan-500/20 flex items-center justify-center text-[10px] text-cyan-400 border border-cyan-500/30">1</span>
                    <span>Pre-Bank at the Boat Ramp</span>
                  </div>
                  <p className="text-slate-400 pl-7 leading-relaxed">
                    While connected to Wi-Fi at home or cellular LTE at the boat ramp, tap <strong className="text-slate-200">BANK 50-MI MAP</strong> (in the top-left map header or in Settings). LEDGEr downloads satellite tiles covering a 50-mile radius directly into local device storage.
                  </p>
                </div>

                <div className="p-3 rounded-xl bg-slate-950 border border-slate-800/80 space-y-1">
                  <div className="flex items-center gap-2 font-bold text-emerald-300 font-mono">
                    <span className="w-5 h-5 rounded-full bg-emerald-500/20 flex items-center justify-center text-[10px] text-emerald-400 border border-emerald-500/30">2</span>
                    <span>Smart GPS Check Saves Your Data</span>
                  </div>
                  <p className="text-slate-400 pl-7 leading-relaxed">
                    If you return to the same ramp, LEDGEr calculates your distance to the previous bank. If you're within 1 mile, it displays <strong className="text-emerald-400">MAPS CURRENT (GPS UNCHANGED)</strong>—preventing redundant downloads and saving phone battery.
                  </p>
                </div>

                <div className="p-3 rounded-xl bg-slate-950 border border-slate-800/80 space-y-1">
                  <div className="flex items-center gap-2 font-bold text-amber-300 font-mono">
                    <span className="w-5 h-5 rounded-full bg-amber-500/20 flex items-center justify-center text-[10px] text-amber-400 border border-amber-500/30">3</span>
                    <span>Towing to a New Ramp</span>
                  </div>
                  <p className="text-slate-400 pl-7 leading-relaxed">
                    When you trail to a different river pool (&gt; 1 mile away), LEDGEr alerts <strong className="text-amber-300">New GPS Location Detected</strong> with the exact distance moved, offering a 1-tap update for the new 50-mile zone.
                  </p>
                </div>

                <div className="p-3 rounded-xl bg-slate-950 border border-slate-800/80 space-y-1">
                  <div className="flex items-center gap-2 font-bold text-slate-300 font-mono">
                    <span className="w-5 h-5 rounded-full bg-slate-800 flex items-center justify-center text-[10px] text-slate-300 border border-slate-700">4</span>
                    <span>Visual 50-Mile Coverage Ring</span>
                  </div>
                  <p className="text-slate-400 pl-7 leading-relaxed">
                    Toggle <strong className="text-slate-200">Show 50-Mi Ring on Map</strong> in the banking popover to view a cyan circle on your navigation map marking your exact cached safety perimeter.
                  </p>
                </div>

                <div className="p-3 rounded-xl bg-slate-950 border border-slate-800/80 space-y-1">
                  <div className="flex items-center gap-2 font-bold text-cyan-400 font-mono">
                    <span className="w-5 h-5 rounded-full bg-cyan-500/20 flex items-center justify-center text-[10px] text-cyan-400 border border-cyan-500/30">5</span>
                    <span>Decoupled Map Browsing (Preserves True Boat GPS)</span>
                  </div>
                  <p className="text-slate-400 pl-7 leading-relaxed">
                    Freely drag, explore river bends, and inspect upstream honey holes. Panning the camera will <strong className="text-slate-200">never override your true vessel GPS fix</strong>—your next catch will always stamp your actual boat location, not the map center.
                  </p>
                </div>
              </div>
            </div>

            {/* Guide Section 2: Deck Mode Catch Logging, Photo EXIF GPS & Inline Editing */}
            <div className="p-5 rounded-2xl bg-slate-900/90 border border-slate-800 space-y-4 shadow-lg">
              <div className="flex items-center gap-3">
                <div className="p-2 bg-orange-500/20 text-orange-400 rounded-xl border border-orange-500/30">
                  <Zap className="w-5 h-5" />
                </div>
                <div>
                  <span className="text-[10px] font-mono font-bold uppercase tracking-wider text-orange-400 block">
                    Step-by-Step 02
                  </span>
                  <h3 className="text-base font-bold text-white font-mono">
                    10-Second Catch Logging, Photo EXIF GPS &amp; Full Editing
                  </h3>
                </div>
              </div>

              <div className="space-y-2.5 text-xs">
                <div className="p-3 rounded-xl bg-slate-950 border border-slate-800/80 space-y-1">
                  <div className="flex items-center gap-2 font-bold text-orange-300 font-mono">
                    <span>1. Tap "+ LOG CATCH" or "Drop Pin &amp; Log Spot"</span>
                  </div>
                  <p className="text-slate-400 leading-relaxed">
                    Large high-contrast buttons designed for wet hands in direct glare. Choose <strong className="text-slate-200">Boat</strong> or <strong className="text-slate-200">Bank</strong> mode, target species (Blue Catfish, Flathead, Channel Catfish, Bullhead, Freshwater Drum, Gar), bait used (with automatic State DNR advisory if selecting Bass), 8 standardized catfish presentations, strike depth, current, structure, clarity, and weight/length.
                  </p>
                </div>

                <div className="p-3 rounded-xl bg-slate-950 border border-slate-800/80 space-y-1">
                  <div className="flex items-center gap-2 font-bold text-sky-300 font-mono">
                    <span>2. Live GPS Guard &amp; Interactive "Pick on Map" Crosshair</span>
                  </div>
                  <p className="text-slate-400 leading-relaxed">
                    LEDGEr automatically captures live GPS, barometric pressure, USGS river flow, moon phase, and Solunar rating. A source badge (<strong className="text-amber-300">CURRENT GPS</strong>, <strong className="text-emerald-400">MAP SPOT</strong>, <strong className="text-sky-300">PHOTO GPS</strong>, or <strong className="text-violet-300">CUSTOM SPOT</strong>) always confirms where the pin is placed. If live GPS hasn&apos;t locked yet, LEDGEr warns you instead of silently stamping stale coords—tap <strong className="text-orange-400">Pick on Map</strong> to aim the satellite crosshair without losing any form fields you already filled in.
                  </p>
                </div>

                <div className="p-3 rounded-xl bg-slate-950 border border-slate-800/80 space-y-1">
                  <div className="flex items-center gap-2 font-bold text-lime-300 font-mono">
                    <span>3. Automatic Photo EXIF GPS &amp; Capture Time</span>
                  </div>
                  <p className="text-slate-400 leading-relaxed">
                    Logging a fish later at the ramp or home? Attach a phone photo and LEDGEr reads its embedded <strong className="text-sky-300">EXIF GPS coordinates and original capture time</strong> before compressing the image under 500 KB for fast offline IndexedDB storage.
                  </p>
                </div>

                <div className="p-3 rounded-xl bg-slate-950 border border-slate-800/80 space-y-1">
                  <div className="flex items-center gap-2 font-bold text-cyan-300 font-mono">
                    <span>4. Full Inline Editing, "Move Pin on Map" &amp; "Log Another Here"</span>
                  </div>
                  <p className="text-slate-400 leading-relaxed">
                    Open any catch from the Map or <strong className="text-white">Master Logbook</strong> to edit Fish Identity (species, weight, length, boat/bank, date/time), Tactical Setup, Field Notes, or Photos (Add, Replace, Rotate 90°, Remove, or apply newly detected Photo EXIF GPS). Tap <strong className="text-orange-400">Move Pin on Map</strong> to relocate the marker directly on the satellite map, tap <strong className="text-cyan-400">Edit Coords</strong> to type coordinates or snap to live GPS, or tap <strong className="text-emerald-400">Log Another Fish Here</strong> to rapidly log repeat bites at the exact same honey hole.
                  </p>
                </div>
              </div>
            </div>

            {/* Guide Section 3: Catch GPS Thermal Heat Map & Map Layers */}
            <div className="p-5 rounded-2xl bg-slate-900/90 border border-slate-800 space-y-4 shadow-lg">
              <div className="flex items-center gap-3">
                <div className="p-2 bg-amber-500/20 text-amber-400 rounded-xl border border-amber-500/30">
                  <Flame className="w-5 h-5" />
                </div>
                <div>
                  <span className="text-[10px] font-mono font-bold uppercase tracking-wider text-amber-400 block">
                    Step-by-Step 03
                  </span>
                  <h3 className="text-base font-bold text-white font-mono">
                    Catch GPS Heat Map, Base Layers &amp; Filters
                  </h3>
                </div>
              </div>

              <div className="space-y-2.5 text-xs">
                <div className="p-3 rounded-xl bg-slate-950 border border-slate-800/80 space-y-1">
                  <div className="font-bold text-amber-300 font-mono">Thermal Catch Heat Map ("HEAT: ON")</div>
                  <p className="text-slate-400 leading-relaxed">
                    Tap the <strong className="text-amber-400">HEAT</strong> pill in the top-left of the Tactical Map to toggle the live thermal density overlay showing your hottest producing ledges and holes. Tap the sliders icon beside it to customize <strong className="text-white">Coverage</strong> (Norm / Wide / Ultra), <strong className="text-white">Connect Close Spots</strong> (interpolated river corridors), <strong className="text-white">Opacity</strong> (50% / 75% / 100%), <strong className="text-white">Show Waypoint Pins</strong>, and <strong className="text-white">Exclude Bait Logs</strong>.
                  </p>
                </div>

                <div className="p-3 rounded-xl bg-slate-950 border border-slate-800/80 space-y-1">
                  <div className="font-bold text-sky-300 font-mono">5 Switchable Map Base Layers &amp; Filters</div>
                  <p className="text-slate-400 leading-relaxed">
                    Tap the top-right <strong className="text-orange-400">Layers</strong> button to switch between <strong className="text-white">Hybrid Satellite</strong>, <strong className="text-white">Nautical / Street</strong>, <strong className="text-white">Tactical Dark</strong>, <strong className="text-white">Topo Contours</strong>, and <strong className="text-white">ESRI Aerial</strong>. Use the top-left <strong className="text-white">FILTERS</strong> drawer to slice map pins and heat density by species, mode, weight, or date range.
                  </p>
                </div>

                <div className="p-3 rounded-xl bg-slate-950 border border-slate-800/80 space-y-1">
                  <div className="font-bold text-emerald-300 font-mono">Clustered Waypoints &amp; Target Reticle Pinning</div>
                  <p className="text-slate-400 leading-relaxed">
                    Multiple fish caught on the same drop-off automatically group into a numbered cluster pin—tap it to open the <strong className="text-white">Clustered Waypoints</strong> sheet. Toggle the top-right <strong className="text-orange-400">Crosshair</strong> reticle anytime to aim at structure and tap <strong className="text-orange-400">Drop Pin At Reticle</strong>.
                  </p>
                </div>
              </div>
            </div>

            {/* Guide Section 4: 3D Flippable Trophy Baseball Card Studio & Showcase Theater */}
            <div className="p-5 rounded-2xl bg-slate-900/90 border border-slate-800 space-y-4 shadow-lg">
              <div className="flex items-center gap-3">
                <div className="p-2 bg-purple-500/20 text-purple-400 rounded-xl border border-purple-500/30">
                  <Award className="w-5 h-5" />
                </div>
                <div>
                  <span className="text-[10px] font-mono font-bold uppercase tracking-wider text-purple-400 block">
                    Step-by-Step 04
                  </span>
                  <h3 className="text-base font-bold text-white font-mono">
                    3D Trophy Baseball Card Studio &amp; Showcase Theater
                  </h3>
                </div>
              </div>

              <div className="space-y-2.5 text-xs">
                <div className="p-3 rounded-xl bg-slate-950 border border-slate-800/80 space-y-1">
                  <div className="font-bold text-purple-300 font-mono">3D Flippable Deck Carousel &amp; Theater Mode</div>
                  <p className="text-slate-400 leading-relaxed">
                    Open <strong className="text-amber-400">Open Baseball Card Studio</strong> from any catch (or launch <strong className="text-white">Deck Showcase Theater</strong> from Master Logbook). Tap the card (or press Space) to flip between the Front Photo and Back Official Stats, swipe left/right or tap the <strong className="text-amber-300">Deck Filmstrip</strong> to browse your collection, and toggle <strong className="text-white">Theater Mode</strong> for edge-to-edge fullscreen display.
                  </p>
                </div>

                <div className="p-3 rounded-xl bg-slate-950 border border-slate-800/80 space-y-1">
                  <div className="font-bold text-emerald-300 font-mono">100% Uncropped Photo Fit, 90° Rotate &amp; 3 Themes</div>
                  <p className="text-slate-400 leading-relaxed">
                    Photos automatically render in <strong className="text-emerald-400">Full Photo Fit (100% Uncropped &amp; Aspect-Ratio Locked)</strong> over an ambient blurred backdrop so your catch is never stretched or cut off. Tap <strong className="text-amber-300">Rotate 90°</strong> to lock orientation, and switch between <strong className="text-white">Vintage Gold</strong>, <strong className="text-white">River Blue</strong>, and <strong className="text-white">Stealth Ops</strong> themes.
                  </p>
                </div>

                <div className="p-3 rounded-xl bg-slate-950 border border-slate-800/80 space-y-1">
                  <div className="font-bold text-amber-300 font-mono">AI Scouting Quote, Honey-Hole Privacy Lock &amp; 2-Card PNG Export</div>
                  <p className="text-slate-400 leading-relaxed">
                    Tap <strong className="text-amber-400">AI Generate Quote</strong> to write a custom back-card scouting report from your real streamflow, moon phase, and bait data. Toggle <strong className="text-amber-300">Hide Honey-Hole GPS</strong> before sharing to mask exact coordinates, then export crisp <strong className="text-white">1080×1500 Front &amp; Back PNGs</strong> or tap <strong className="text-slate-200">Copy Caption</strong> for Instagram &amp; Facebook.
                  </p>
                </div>
              </div>
            </div>

            {/* Guide Section 5: Offline IndexedDB, Google Cloud Sync & Backups */}
            <div className="p-5 rounded-2xl bg-slate-900/90 border border-slate-800 space-y-4 shadow-lg">
              <div className="flex items-center gap-3">
                <div className="p-2 bg-emerald-500/20 text-emerald-400 rounded-xl border border-emerald-500/30">
                  <Cloud className="w-5 h-5" />
                </div>
                <div>
                  <span className="text-[10px] font-mono font-bold uppercase tracking-wider text-emerald-400 block">
                    Step-by-Step 05
                  </span>
                  <h3 className="text-base font-bold text-white font-mono">
                    IndexedDB Storage, Google Cloud Sync &amp; Backups
                  </h3>
                </div>
              </div>

              <p className="text-xs text-slate-300 leading-relaxed">
                LEDGEr writes every catch and photo to high-capacity <strong className="text-white">IndexedDB</strong> first so it works reliably with 0 cell bars—with optional private cloud mirroring across your devices:
              </p>

              <div className="space-y-2.5 text-xs">
                <div className="p-3 rounded-xl bg-slate-950 border border-slate-800/80 space-y-1">
                  <div className="font-bold text-emerald-400 font-mono">Optional Google Account Cross-Device Sync</div>
                  <p className="text-slate-400 leading-relaxed">
                    Tap <strong className="text-white">Sign In / Sync</strong> in the top header or visit <strong className="text-white">Settings → Google Account &amp; Multi-Device Sync</strong>. Sign in with the same Google account on your phone and desktop to automatically mirror catches, waypoints, and compressed photos via private Firebase Firestore &amp; Cloud Storage (strictly isolated to your account). Includes built-in daily quota protection so offline saves never fail.
                  </p>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div className="p-3 rounded-xl bg-slate-950 border border-slate-800/80 space-y-1">
                    <div className="font-bold text-amber-400 font-mono">Export / Restore JSON Backup</div>
                    <p className="text-slate-400 leading-relaxed">
                      Downloads a portable JSON archive of your entire catch ledger (coordinates, telemetry, and notes). Use <strong className="text-slate-200">Restore JSON Backup</strong> in Settings to load it onto any device.
                    </p>
                  </div>

                  <div className="p-3 rounded-xl bg-slate-950 border border-slate-800/80 space-y-1">
                    <div className="font-bold text-sky-400 font-mono">Export CSV Spreadsheet</div>
                    <p className="text-slate-400 leading-relaxed">
                      Downloads an Excel/Sheets compatible spreadsheet with columns for date, time, species, length, weight, bait, GPS, and environmental telemetry.
                    </p>
                  </div>
                </div>
              </div>

              {/* Local Photo Storage & Repair Banner */}
              <div className="p-3.5 rounded-xl bg-cyan-950/40 border border-cyan-500/40 space-y-1.5 text-xs">
                <div className="flex items-center gap-2 font-bold text-cyan-300 font-mono">
                  <Sparkles className="w-4 h-4 text-cyan-400" />
                  <span>Persistent Storage Protection &amp; Photo Auto-Repair</span>
                </div>
                <p className="text-slate-300 leading-relaxed">
                  Check <strong className="text-white">Settings → Offline Database &amp; Backups</strong> to monitor your device storage cap and confirm <strong className="text-emerald-400">Protected</strong> persistent storage status. If a photo ever fails to display after an offline trip, tap <strong className="text-cyan-300">Scan &amp; Repair Photos</strong> to re-hydrate local IndexedDB photo links and verify trophy cards.
                </p>
              </div>
            </div>

            {/* Guide Section 6: Tactical Pattern Analytics & Rig Matrices */}
            <div id="step-06-tactical" className="p-5 rounded-2xl bg-slate-900/90 border border-slate-800 space-y-4 shadow-lg">
              <div className="flex items-center gap-3">
                <div className="p-2 bg-amber-500/20 text-amber-400 rounded-xl border border-amber-500/30">
                  <BarChart3 className="w-5 h-5" />
                </div>
                <div>
                  <span className="text-[10px] font-mono font-bold uppercase tracking-wider text-amber-400 block">
                    Step-by-Step 06
                  </span>
                  <h3 className="text-base font-bold text-white font-mono">
                    Tactical Pattern Analytics & Rig Matrices
                  </h3>
                </div>
              </div>

              <p className="text-xs sm:text-sm text-slate-300 leading-relaxed">
                As you log catches over time, LEDGEr unlocks deep tactical correlations—decoding the seasonal, hydrological, and rigging combinations that actually trigger river strikes.
              </p>

              <div className="space-y-2.5 text-xs">
                {/* 1. Species-Specific Filtering */}
                <div className="p-3.5 rounded-xl bg-slate-950 border border-slate-800/80 space-y-1.5">
                  <div className="flex items-center gap-2 font-bold text-amber-300 font-mono">
                    <span className="w-5 h-5 rounded-full bg-amber-500/20 flex items-center justify-center text-[10px] text-amber-400 border border-amber-500/30">1</span>
                    <span>Species-Specific Behavioral Slicing</span>
                  </div>
                  <p className="text-slate-400 pl-7 leading-relaxed">
                    Tap any species tab (<strong className="text-sky-400">Blue Catfish</strong>, <strong className="text-amber-400">Flathead Catfish</strong>, <strong className="text-emerald-400">Channel Catfish</strong>, or any other logged species) in the Historical Pattern Suite. Every graph and ranking recalculates exclusively for that fish:
                  </p>
                  <ul className="list-disc pl-11 space-y-1 text-slate-400 leading-relaxed">
                    <li><strong className="text-sky-300">Blue Catfish:</strong> Reveals current seam speeds, ledge drop-offs, and deep winter basin migrations.</li>
                    <li><strong className="text-amber-300">Flathead Catfish:</strong> Isolates heavy timber, rootwad slack eddies, and nocturnal live-bait strikes.</li>
                    <li><strong className="text-emerald-300">Channel Catfish:</strong> Highlights mid-depth flats, rip-rap points, and scent dispersion rigs.</li>
                  </ul>
                </div>

                {/* 2. Presentations & Deadly Rig Combos */}
                <div className="p-3.5 rounded-xl bg-slate-950 border border-slate-800/80 space-y-1.5">
                  <div className="flex items-center gap-2 font-bold text-orange-300 font-mono">
                    <span className="w-5 h-5 rounded-full bg-orange-500/20 flex items-center justify-center text-[10px] text-orange-400 border border-orange-500/30">2</span>
                    <span>Deadly Presentation &amp; Rig Rankings</span>
                  </div>
                  <p className="text-slate-400 pl-7 leading-relaxed">
                    Compares Santee Cooper Rigs (pegging bait above bottom silt), Carolina Slip-Sinkers, Bumping Bottom, Drifting/Dragging Boards, and Suspended Down-Rods. Shows both total strike volume and <strong className="text-white">average weight per rig</strong> so you can distinguish &quot;dink catchers&quot; from trophy setups.
                  </p>
                </div>

                {/* 3. Bait Normalization Engine */}
                <div className="p-3.5 rounded-xl bg-slate-950 border border-slate-800/80 space-y-1.5">
                  <div className="flex items-center gap-2 font-bold text-lime-300 font-mono">
                    <span className="w-5 h-5 rounded-full bg-lime-500/20 flex items-center justify-center text-[10px] text-lime-400 border border-lime-500/30">3</span>
                    <span>Bait Normalization Engine</span>
                  </div>
                  <p className="text-slate-400 pl-7 leading-relaxed">
                    Never worry about typing inconsistencies on deck. Whether you typed &quot;cut skip&quot;, &quot;skipjack chunk&quot;, &quot;fresh skipjack&quot;, or &quot;skip head&quot;, LEDGEr automatically cleans and consolidates them into unified categories for accurate historical analytics.
                  </p>
                </div>

                {/* 4. River Flow & Barometric Fronts */}
                <div className="p-3.5 rounded-xl bg-slate-950 border border-slate-800/80 space-y-1.5">
                  <div className="flex items-center gap-2 font-bold text-cyan-300 font-mono">
                    <span className="w-5 h-5 rounded-full bg-cyan-500/20 flex items-center justify-center text-[10px] text-cyan-400 border border-cyan-500/30">4</span>
                    <span>River Flow Bands &amp; Pressure Front Trends</span>
                  </div>
                  <p className="text-slate-400 pl-7 leading-relaxed">
                    Tracks fish activity across river discharge velocity bands and barometric front movements: <strong className="text-emerald-400">Falling Pressure (&lt; 29.85 inHg)</strong> triggers aggressive pre-frontal feeding, while <strong className="text-slate-300">Post-Front High Pressure (&gt; 30.15 inHg)</strong> tightens fish deep into heavy structure.
                  </p>
                </div>

                {/* 5. Trophy Mode Slicing */}
                <div className="p-3.5 rounded-xl bg-slate-950 border border-slate-800/80 space-y-1.5">
                  <div className="flex items-center gap-2 font-bold text-purple-300 font-mono">
                    <span className="w-5 h-5 rounded-full bg-purple-500/20 flex items-center justify-center text-[10px] text-purple-400 border border-purple-500/30">5</span>
                    <span>Trophy Mode Filter (Adjustable 10+ / 20+ Lbs)</span>
                  </div>
                  <p className="text-slate-400 pl-7 leading-relaxed">
                    Flip the <strong className="text-purple-400">Trophy Only</strong> switch (defaults to 20+ lbs, adjustable threshold) to strip out smaller numbers. Discover the exact baits, current seams, and depths that produce giant river catfish versus average schoolies.
                  </p>
                </div>
              </div>
            </div>

            {/* Guide Section 7: Today's Tactical Gameplan */}
            <div id="step-07-gameplan" className="p-5 rounded-2xl bg-slate-900/90 border border-slate-800 space-y-4 shadow-lg">
              <div className="flex items-center gap-3">
                <div className="p-2 bg-sky-500/20 text-sky-400 rounded-xl border border-sky-500/30">
                  <Compass className="w-5 h-5" />
                </div>
                <div>
                  <span className="text-[10px] font-mono font-bold uppercase tracking-wider text-sky-400 block">
                    Step-by-Step 07
                  </span>
                  <h3 className="text-base font-bold text-white font-mono">
                    Today's Tactical Gameplan & Live USGS Matching
                  </h3>
                </div>
              </div>

              <p className="text-xs sm:text-sm text-slate-300 leading-relaxed">
                Before dropping your lines in the water, open <strong className="text-amber-400">Today's Tactical Gameplan</strong> (the top toggle in Pattern Engine) to answer the #1 question on the water: <em>"What setup has the highest probability of catching fish right now?"</em>
              </p>

              <div className="space-y-2.5 text-xs">
                <div className="p-3.5 rounded-xl bg-slate-950 border border-slate-800/80 space-y-1.5">
                  <div className="flex items-center gap-2 font-bold text-sky-300 font-mono">
                    <span className="w-5 h-5 rounded-full bg-sky-500/20 flex items-center justify-center text-[10px] text-sky-400 border border-sky-500/30">1</span>
                    <span>Live USGS Hydrology Telemetry Stream</span>
                  </div>
                  <p className="text-slate-400 pl-7 leading-relaxed">
                    LEDGEr contacts the closest <strong className="text-white">USGS Water Services river monitoring station</strong> based on your GPS fix, streaming real-time streamflow discharge (CFS) and river gage height directly to your phone.
                  </p>
                </div>

                <div className="p-3.5 rounded-xl bg-slate-950 border border-slate-800/80 space-y-1.5">
                  <div className="flex items-center gap-2 font-bold text-emerald-300 font-mono">
                    <span className="w-5 h-5 rounded-full bg-emerald-500/20 flex items-center justify-center text-[10px] text-emerald-400 border border-emerald-500/30">2</span>
                    <span>Environmental Similarity Engine</span>
                  </div>
                  <p className="text-slate-400 pl-7 leading-relaxed">
                    The engine computes a mathematical match score comparing today's live conditions (river flow, barometric trend, time of day, Solunar rating) against your past successes. It delivers:
                  </p>
                  <ul className="list-disc pl-11 space-y-1 text-slate-400 leading-relaxed">
                    <li><strong className="text-white">Primary Recommended Rig & Bait:</strong> Highest-confidence rig, bait type, and target strike depth.</li>
                    <li><strong className="text-white">Optimal Structure & Current:</strong> Exact river features to anchor or drift (e.g. Channel Ledge, Eddy Seam, Scour Hole).</li>
                    <li><strong className="text-white">Celestial Feeding Schedule:</strong> Upcoming Major and Minor Solunar feed windows calculated for your latitude/longitude.</li>
                  </ul>
                </div>

                <div className="p-3.5 rounded-xl bg-slate-950 border border-slate-800/80 space-y-1.5">
                  <div className="flex items-center gap-2 font-bold text-orange-300 font-mono">
                    <span className="w-5 h-5 rounded-full bg-orange-500/20 flex items-center justify-center text-[10px] text-orange-400 border border-orange-500/30">3</span>
                    <span>1-Tap &quot;Deploy Setup to Log Catch&quot;</span>
                  </div>
                  <p className="text-slate-400 pl-7 leading-relaxed">
                    Tap the glowing amber <strong className="text-orange-400">&quot;Deploy Setup to Log Catch&quot;</strong> button. LEDGEr instantly opens the catch modal prefilled with the recommended species, presentation rig, bait, target depth, and structure—allowing you to log a strike in seconds with minimal tapping.
                  </p>
                </div>

                <div className="p-3.5 rounded-xl bg-slate-950 border border-slate-800/80 space-y-1.5">
                  <div className="flex items-center gap-2 font-bold text-cyan-300 font-mono">
                    <span className="w-5 h-5 rounded-full bg-cyan-500/20 flex items-center justify-center text-[10px] text-cyan-400 border border-cyan-500/30">4</span>
                    <span>Interactive Top Ticker Guides (Barometer &amp; Moon Phase)</span>
                  </div>
                  <p className="text-slate-400 pl-7 leading-relaxed">
                    Tap <strong className="text-cyan-300">PRESSURE</strong> in the live top ticker to open the <strong className="text-white">Barometric Pressure Guide &amp; Interactive Barometer Dial</strong>, or tap the <strong className="text-indigo-300">Moon &amp; Bite</strong> indicator to open the <strong className="text-white">Lunar Fishing Master Guide</strong> auto-focused on today&apos;s moon phase.
                  </p>
                </div>
              </div>
            </div>

            {/* Guide Section 8: River Navigation, Decoupled Boat GPS & Pin Relocation */}
            <div id="step-08-navigation" className="p-5 rounded-2xl bg-slate-900/90 border border-slate-800 space-y-4 shadow-lg">
              <div className="flex items-center gap-3">
                <div className="p-2 bg-emerald-500/20 text-emerald-400 rounded-xl border border-emerald-500/30">
                  <MapPin className="w-5 h-5" />
                </div>
                <div>
                  <span className="text-[10px] font-mono font-bold uppercase tracking-wider text-emerald-400 block">
                    Step-by-Step 08
                  </span>
                  <h3 className="text-base font-bold text-white font-mono">
                    River Navigation, Decoupled Boat GPS &amp; Pin Relocation
                  </h3>
                </div>
              </div>

              <div className="space-y-2.5 text-xs">
                <div className="p-3.5 rounded-xl bg-slate-950 border border-slate-800/80 space-y-1.5">
                  <div className="font-bold text-emerald-300 font-mono">Decoupled Map Exploration (Never Loses Your Boat)</div>
                  <p className="text-slate-400 leading-relaxed">
                    Freely drag and zoom the satellite map to scout river bends, tailwaters, or locks 10 miles downstream. Panning the camera will <strong className="text-white">never override or drift your vessel&apos;s actual locked GPS fix</strong>. Whenever you tap Log Catch, it stamps your boat&apos;s real live GPS unless you explicitly pick a spot on the map or use Photo EXIF GPS.
                  </p>
                </div>

                <div className="p-3.5 rounded-xl bg-slate-950 border border-slate-800/80 space-y-1.5">
                  <div className="font-bold text-cyan-300 font-mono">Top-Right Navigation Bar (GPS Snap, Fit All &amp; Target Reticle)</div>
                  <p className="text-slate-400 leading-relaxed">
                    Use the top-right map toolbar to zoom (+/-), switch map base layers, tap the <strong className="text-sky-400">Navigation Arrow</strong> to fly smoothly back to your live vessel GPS, tap <strong className="text-white">Fit All Catches</strong> to frame every logged waypoint, or toggle the <strong className="text-orange-400">Crosshair Reticle</strong> to drop a pin at any structure on screen.
                  </p>
                </div>

                <div className="p-3.5 rounded-xl bg-slate-950 border border-slate-800/80 space-y-1.5">
                  <div className="font-bold text-amber-300 font-mono">Interactive &quot;Move Pin on Map&quot; &amp; Hardware Back Navigation</div>
                  <p className="text-slate-400 leading-relaxed">
                    Need to fine-tune a waypoint after steep bluffs or tree cover drifted your fix? Open the catch and tap <strong className="text-orange-400">Move Pin on Map</strong> to drag the satellite map under the crosshair and save, or tap <strong className="text-cyan-400">Edit Coords</strong> to type lat/lon or snap to your current GPS. On Android phones, the system back button / edge swipe cleanly closes pickers, modals, and returns to the Tactical Map.
                  </p>
                </div>
              </div>
            </div>

          </div>
        )}

        {/* TAB 2: BETA TESTER FIELD GUIDE */}
        {activeTab === 'beta' && (
          <div className="space-y-6 animate-in fade-in duration-150">
            
            {/* Beta Mission Header & Quick Action Card */}
            <div className="p-5 rounded-2xl bg-gradient-to-br from-amber-950/50 via-slate-900 to-slate-900 border-2 border-amber-500/40 shadow-xl space-y-4">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div className="flex items-start gap-3">
                  <div className="p-2.5 bg-amber-500/20 text-amber-400 rounded-xl border border-amber-500/30 shrink-0">
                    <FlaskConical className="w-6 h-6" />
                  </div>
                  <div>
                    <span className="text-[10px] font-mono font-bold uppercase tracking-wider bg-amber-500/20 text-amber-300 border border-amber-500/30 px-2 py-0.5 rounded-full inline-block mb-1">
                      Official Beta Testing Protocol
                    </span>
                    <h2 className="text-lg sm:text-xl font-black text-white font-mono tracking-tight">
                      Beta Tester Onboarding & Field Guide
                    </h2>
                    <p className="text-xs text-slate-300 font-sans mt-0.5">
                      Everything needed from the first invite message to field testing on the river deck with wet hands and zero cell reception.
                    </p>
                  </div>
                </div>

                <div className="flex flex-col sm:flex-row gap-2 shrink-0 pt-2 sm:pt-0">
                  <button
                    type="button"
                    id="btn-copy-beta-invite-guide"
                    onClick={handleCopyInvite}
                    className="flex items-center justify-center gap-1.5 px-3.5 py-2 bg-slate-800 hover:bg-slate-700 text-amber-300 border border-amber-500/30 rounded-xl text-xs font-mono font-bold transition active:scale-95 cursor-pointer shadow"
                  >
                    {copiedInvite ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5" />}
                    <span>{copiedInvite ? 'Invite Copied!' : 'Copy Invite SMS'}</span>
                  </button>
                  <button
                    type="button"
                    id="btn-email-feedback-guide"
                    onClick={handleEmailFeedback}
                    className="flex items-center justify-center gap-1.5 px-3.5 py-2 bg-amber-500 hover:bg-amber-400 text-slate-950 rounded-xl text-xs font-mono font-black transition active:scale-95 cursor-pointer shadow"
                  >
                    <Mail className="w-3.5 h-3.5" />
                    <span>Send Feedback</span>
                  </button>
                </div>
              </div>

              {copiedInvite && (
                <div className="p-2.5 rounded-xl bg-emerald-950/80 border border-emerald-500/40 text-emerald-300 text-xs font-mono flex items-center gap-2 animate-in fade-in">
                  <CheckCircle className="w-4 h-4 text-emerald-400 shrink-0" />
                  <span>Tester invitation text copied to clipboard! Ready to paste into Messages, WhatsApp, or email.</span>
                </div>
              )}
            </div>

            {/* Phase 1: Invitation & 10-Second Home Screen Installation */}
            <div className="p-5 rounded-2xl bg-slate-900/90 border border-slate-800 space-y-4 shadow-lg">
              <div className="flex items-center gap-3">
                <div className="p-2 bg-amber-500/20 text-amber-400 rounded-xl border border-amber-500/30">
                  <Smartphone className="w-5 h-5" />
                </div>
                <div>
                  <span className="text-[10px] font-mono font-bold uppercase tracking-wider text-amber-400 block">
                    Phase 01 • Before Leaving Home
                  </span>
                  <h3 className="text-base font-bold text-white font-mono">
                    Installation & Device Permissions
                  </h3>
                </div>
              </div>

              {/* Crucial in-app browser warning */}
              <div className="p-3.5 rounded-xl bg-red-950/40 border border-red-500/40 space-y-1 text-xs">
                <div className="flex items-center gap-2 font-bold text-red-300 font-mono">
                  <AlertTriangle className="w-4 h-4 text-red-400 shrink-0" />
                  <span>CRITICAL: Avoid In-App Social Browsers</span>
                </div>
                <p className="text-slate-300 leading-relaxed pl-6">
                  If someone opens the invite link inside <strong>Facebook Messenger, Instagram, or text-message webviews</strong>, features like home screen icons, camera access, and offline map caching will be blocked. Testers must open the link directly in <strong>Safari (iPhone)</strong> or <strong>Chrome (Android)</strong>.
                </p>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                {/* iOS Setup */}
                <div className="p-3.5 rounded-xl bg-slate-950 border border-slate-800 space-y-2">
                  <div className="flex items-center gap-2 font-bold text-amber-400 font-mono">
                    <span className="w-5 h-5 rounded-full bg-amber-500/20 flex items-center justify-center text-[10px] text-amber-400 border border-amber-500/30">🍎</span>
                    <span>iPhone / iPad (iOS Safari)</span>
                  </div>
                  <ol className="list-decimal pl-5 space-y-1 text-slate-300 leading-relaxed">
                    <li>Open invite link in <strong className="text-white">Safari</strong>.</li>
                    <li>Tap the <strong className="text-white">Share button</strong> (square with arrow pointing up).</li>
                    <li>Scroll down and tap <strong className="text-white">"Add to Home Screen"</strong>.</li>
                    <li>Tap <strong className="text-white">"Add"</strong> in the top-right. The <strong className="text-orange-400">LEDGEr</strong> icon will appear on the home screen.</li>
                  </ol>
                </div>

                {/* Android Setup */}
                <div className="p-3.5 rounded-xl bg-slate-950 border border-slate-800 space-y-2">
                  <div className="flex items-center gap-2 font-bold text-emerald-400 font-mono">
                    <span className="w-5 h-5 rounded-full bg-emerald-500/20 flex items-center justify-center text-[10px] text-emerald-400 border border-emerald-500/30">🤖</span>
                    <span>Android (Google Chrome)</span>
                  </div>
                  <ol className="list-decimal pl-5 space-y-1 text-slate-300 leading-relaxed">
                    <li>Open invite link in <strong className="text-white">Google Chrome</strong>.</li>
                    <li>Tap the <strong className="text-white">three dots menu (⋮)</strong> in the top-right corner.</li>
                    <li>Tap <strong className="text-white">"Install App"</strong> or <strong className="text-white">"Add to Home screen"</strong>.</li>
                    <li>Confirm install. The <strong className="text-orange-400">LEDGEr</strong> app launches full-screen.</li>
                  </ol>
                </div>
              </div>

              {/* Permissions Checklist */}
              <div className="p-3.5 rounded-xl bg-slate-950 border border-slate-800 space-y-2 text-xs">
                <span className="font-mono font-bold text-slate-300 block">Required Device Permissions Checklist:</span>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-slate-400">
                  <div className="flex items-start gap-2">
                    <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0 mt-0.5" />
                    <span><strong className="text-slate-200">Precise Location (GPS):</strong> Must choose "Allow While Using App" with "Precise" toggled ON so coordinates lock within meters.</span>
                  </div>
                  <div className="flex items-start gap-2">
                    <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0 mt-0.5" />
                    <span><strong className="text-slate-200">Camera / Media:</strong> Allow access so photos can be snapped on deck and framed directly onto cards.</span>
                  </div>
                </div>
              </div>
            </div>

            {/* Phase 2: Pre-Trip Ramp Preparation */}
            <div className="p-5 rounded-2xl bg-slate-900/90 border border-slate-800 space-y-4 shadow-lg">
              <div className="flex items-center gap-3">
                <div className="p-2 bg-cyan-500/20 text-cyan-400 rounded-xl border border-cyan-500/30">
                  <Satellite className="w-5 h-5" />
                </div>
                <div>
                  <span className="text-[10px] font-mono font-bold uppercase tracking-wider text-cyan-400 block">
                    Phase 02 • At the Boat Ramp (Wi-Fi / LTE)
                  </span>
                  <h3 className="text-base font-bold text-white font-mono">
                    50-Mile Offline Satellite Banking & Telemetry
                  </h3>
                </div>
              </div>

              <p className="text-xs sm:text-sm text-slate-300 leading-relaxed">
                Before launching the boat into remote river bends where cellular reception vanishes, testers must bank their offline safety cache:
              </p>

              <div className="space-y-2.5 text-xs">
                <div className="p-3 rounded-xl bg-slate-950 border border-slate-800 space-y-1.5">
                  <div className="flex items-center gap-2 font-bold text-cyan-300 font-mono">
                    <span className="w-5 h-5 rounded-full bg-cyan-500/20 flex items-center justify-center text-[10px] text-cyan-400 border border-cyan-500/30">1</span>
                    <span>Bank the 50-Mile Safety Radius</span>
                  </div>
                  <p className="text-slate-400 pl-7 leading-relaxed">
                    While connected to LTE at the ramp, tap <strong className="text-slate-200">BANK 50-MI MAP</strong> (top-left of map or in Settings). Watch the progress bar download satellite and terrain tiles.
                  </p>
                  <p className="text-slate-400 pl-7 leading-relaxed">
                    Toggle <strong className="text-slate-200">Show 50-Mi Ring on Map</strong> to see the <strong className="text-cyan-400">cyan dashed 50-mile safety ring</strong>: inside this circle, satellite imagery continues panning and zooming smoothly with <strong>zero cell signal</strong>.
                  </p>
                </div>

                <div className="p-3 rounded-xl bg-slate-950 border border-slate-800 space-y-1.5">
                  <div className="flex items-center gap-2 font-bold text-cyan-300 font-mono">
                    <span className="w-5 h-5 rounded-full bg-cyan-500/20 flex items-center justify-center text-[10px] text-cyan-400 border border-cyan-500/30">2</span>
                    <span>Check Live Ticker Telemetry, Barometer &amp; Moon Guides</span>
                  </div>
                  <p className="text-slate-400 pl-7 leading-relaxed">
                    Check the top ticker for real-time USGS river flow (CFS), gage height, wind, air temp, barometric pressure trend, and Solunar status. Tap <strong className="text-cyan-300">PRESSURE</strong> or <strong className="text-indigo-300">MOON</strong> directly in the ticker to test the interactive Barometer Dial and Lunar Fishing Master Guide.
                  </p>
                </div>
              </div>
            </div>

            {/* Phase 3: On-the-Water Testing Routine */}
            <div className="p-5 rounded-2xl bg-slate-900/90 border border-slate-800 space-y-4 shadow-lg">
              <div className="flex items-center gap-3">
                <div className="p-2 bg-orange-500/20 text-orange-400 rounded-xl border border-orange-500/30">
                  <Waves className="w-5 h-5" />
                </div>
                <div>
                  <span className="text-[10px] font-mono font-bold uppercase tracking-wider text-orange-400 block">
                    Phase 03 • On the Deck (The Angler Workflow)
                  </span>
                  <h3 className="text-base font-bold text-white font-mono">
                    10-Second Catch Logging, Heat Map &amp; Dead Zone Testing
                  </h3>
                </div>
              </div>

              <div className="space-y-2.5 text-xs">
                {/* 10-Second Logging */}
                <div className="p-3.5 rounded-xl bg-slate-950 border border-slate-800 space-y-1.5">
                  <div className="flex items-center gap-2 font-bold text-orange-300 font-mono">
                    <Zap className="w-4 h-4 text-orange-400" />
                    <span>The 10-Second Wet-Hand Catch &amp; EXIF GPS Test</span>
                  </div>
                  <p className="text-slate-300 leading-relaxed">
                    When a fish is in the net, tap the orange <strong className="text-orange-400">+ LOG CATCH</strong> button. Testers should verify:
                  </p>
                  <ul className="list-disc pl-5 space-y-1 text-slate-400 leading-relaxed">
                    <li><strong className="text-slate-200">Zero Typing Required:</strong> Live GPS coordinates, air temperature, barometric pressure trend, USGS flow, moon phase, and Solunar score are captured automatically.</li>
                    <li><strong className="text-slate-200">Single-Thumb Taps:</strong> Quick-select catfish species (Blue, Flathead, Channel, Bullhead), bait, presentation, depth, and weight/length.</li>
                    <li><strong className="text-slate-200">Photo EXIF GPS &amp; Map Pin Picker:</strong> Test uploading an existing river photo to verify automatic <strong className="text-sky-300">PHOTO GPS</strong> extraction, and test tapping <strong className="text-orange-400">Pick on Map</strong> to aim a pin on satellite imagery without losing form data.</li>
                  </ul>
                </div>

                {/* Heat Map & Pin Relocation */}
                <div className="p-3.5 rounded-xl bg-slate-950 border border-slate-800 space-y-1.5">
                  <div className="flex items-center gap-2 font-bold text-amber-300 font-mono">
                    <Flame className="w-4 h-4 text-amber-400" />
                    <span>Catch GPS Heat Map &amp; Pin Relocation Test</span>
                  </div>
                  <p className="text-slate-300 leading-relaxed">
                    Toggle <strong className="text-amber-400">HEAT: ON</strong> in the top-left of the map and adjust Coverage, Corridor Connections, and Opacity via the sliders icon.
                  </p>
                  <p className="text-slate-400 leading-relaxed">
                    Open a logged catch and test <strong className="text-orange-400">Move Pin on Map</strong> as well as inline editing for fish identity, tactical setup, field notes, and <strong className="text-emerald-400">Log Another Fish Here</strong>.
                  </p>
                </div>

                {/* Airplane Mode Test */}
                <div className="p-3.5 rounded-xl bg-slate-950 border border-orange-500/40 space-y-1.5">
                  <div className="flex items-center gap-2 font-bold text-amber-400 font-mono">
                    <WifiOff className="w-4 h-4 text-orange-400" />
                    <span>The &quot;Dead Zone&quot; Airplane Mode &amp; Cloud Sync Stress Test</span>
                  </div>
                  <p className="text-slate-300 leading-relaxed">
                    Have testers turn on <strong className="text-white">Airplane Mode</strong> on the water to simulate zero cellular coverage:
                  </p>
                  <ul className="list-disc pl-5 space-y-1 text-slate-400 leading-relaxed">
                    <li>Log a catch in Airplane Mode with a photo. Confirm it saves immediately to local IndexedDB storage with <strong>zero error screens or loading freezes</strong>.</li>
                    <li>Check the top header sync badge: It displays <strong className="text-amber-400">Offline</strong> with the queued pending catch count.</li>
                    <li>Turn Airplane Mode OFF (while signed into Google Cloud Sync): Watch LEDGEr verify that both the catch record and binary photo upload to Firebase Cloud Storage succeed before flagging <strong className="text-emerald-400">☁️ Synced</strong>.</li>
                  </ul>
                </div>
              </div>
            </div>

            {/* Phase 4: Trophy Card Studio & Showcase Theater */}
            <div className="p-5 rounded-2xl bg-slate-900/90 border border-slate-800 space-y-4 shadow-lg">
              <div className="flex items-center gap-3">
                <div className="p-2 bg-purple-500/20 text-purple-400 rounded-xl border border-purple-500/30">
                  <Award className="w-5 h-5" />
                </div>
                <div>
                  <span className="text-[10px] font-mono font-bold uppercase tracking-wider text-purple-400 block">
                    Phase 04 • Post-Trip Studio
                  </span>
                  <h3 className="text-base font-bold text-white font-mono">
                    Trophy Baseball Card Studio &amp; Showcase Theater
                  </h3>
                </div>
              </div>

              <div className="space-y-2.5 text-xs">
                <div className="p-3.5 rounded-xl bg-slate-950 border border-slate-800 space-y-1.5">
                  <div className="font-bold text-purple-300 font-mono">Uncropped Photo Fit, Rotation, Deck Swipe &amp; AI Quote Test</div>
                  <p className="text-slate-300 leading-relaxed">
                    Open any catch and tap <strong className="text-purple-400">&quot;Open Baseball Card Studio&quot;</strong>.
                  </p>
                  <ul className="list-disc pl-5 space-y-1 text-slate-400 leading-relaxed">
                    <li>Verify your full fish photo displays <strong className="text-emerald-400">100% uncropped &amp; aspect-ratio locked</strong> over the ambient blurred backdrop, and tap <strong className="text-slate-200">Rotate 90°</strong> to confirm orientation saves cleanly.</li>
                    <li>Swipe left/right or tap the <strong className="text-amber-300">Deck Filmstrip</strong> to flip through catches, try <strong className="text-slate-200">Theater Mode</strong>, switch all 3 card themes, and tap <strong className="text-amber-400">AI Generate Quote</strong>.</li>
                  </ul>
                </div>

                <div className="p-3.5 rounded-xl bg-slate-950 border border-slate-800 space-y-1.5">
                  <div className="font-bold text-amber-300 font-mono">Honey-Hole GPS Privacy Toggle Test</div>
                  <p className="text-slate-300 leading-relaxed">
                    Flip to the back of the card: By default, exact coordinates are printed (<strong className="text-white">📍 HONEY-HOLE GPS: lat°, lon°</strong>).
                  </p>
                  <p className="text-slate-400 leading-relaxed">
                    Test toggling <strong className="text-amber-400">&quot;Hide&quot;</strong> before sharing to social media. Notice how exact coordinates are instantly masked with <strong className="text-slate-200">&quot;CHATTAHOOCHEE RIVER BASIN (HONEY-HOLE HIDDEN)&quot;</strong> to protect your secret structure.
                  </p>
                </div>

                <div className="p-3.5 rounded-xl bg-slate-950 border border-slate-800 space-y-1.5">
                  <div className="font-bold text-cyan-300 font-mono">1080×1500 2-Image Social Carousel Export</div>
                  <p className="text-slate-300 leading-relaxed">
                    Tap <strong className="text-cyan-400">Share Card to Social Apps</strong> or download the <strong className="text-white">2-Card Pack PNG</strong> to generate crisp 1080×1500 Front &amp; Back images (works seamlessly with both local IndexedDB and cloud-synced Firebase Storage photos).
                  </p>
                </div>
              </div>
            </div>

            {/* Phase 5: What to Evaluate & How to Submit Feedback */}
            <div className="p-5 rounded-2xl bg-gradient-to-br from-slate-900 to-slate-950 border border-amber-500/40 space-y-4 shadow-xl">
              <div className="flex items-center gap-3">
                <div className="p-2 bg-amber-500/20 text-amber-400 rounded-xl border border-amber-500/30">
                  <Mail className="w-5 h-5" />
                </div>
                <div>
                  <span className="text-[10px] font-mono font-bold uppercase tracking-wider text-amber-400 block">
                    Phase 05 • Feedback &amp; Bugs
                  </span>
                  <h3 className="text-base font-bold text-white font-mono">
                    Evaluation Criteria &amp; Direct Reporting
                  </h3>
                </div>
              </div>

              <p className="text-xs text-slate-300 leading-relaxed">
                When testers finish their trip, have them review these 4 key evaluation questions:
              </p>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 text-xs font-mono">
                <div className="p-3 rounded-xl bg-slate-950 border border-slate-800 space-y-1">
                  <span className="text-amber-400 font-bold block">1. GPS Accuracy, EXIF &amp; Pin Picker</span>
                  <p className="text-slate-400 font-sans leading-relaxed text-[11px]">
                    Did live GPS lock reliably, and did Photo EXIF GPS and &quot;Pick / Move Pin on Map&quot; put marks in the exact river spot?
                  </p>
                </div>

                <div className="p-3 rounded-xl bg-slate-950 border border-slate-800 space-y-1">
                  <span className="text-amber-400 font-bold block">2. Deck Readability &amp; Heat Map</span>
                  <p className="text-slate-400 font-sans leading-relaxed text-[11px]">
                    Were the high-contrast buttons, Catch GPS Heat Map, and top telemetry ticker easy to read in direct glare?
                  </p>
                </div>

                <div className="p-3 rounded-xl bg-slate-950 border border-slate-800 space-y-1">
                  <span className="text-amber-400 font-bold block">3. Offline Maps &amp; Cloud Sync</span>
                  <p className="text-slate-400 font-sans leading-relaxed text-[11px]">
                    Did banked 50-mile tiles stay sharp with 0 cell bars, and did catches + photos sync cleanly back to Google Cloud?
                  </p>
                </div>

                <div className="p-3 rounded-xl bg-slate-950 border border-slate-800 space-y-1">
                  <span className="text-amber-400 font-bold block">4. Card Studio &amp; PNG Export</span>
                  <p className="text-slate-400 font-sans leading-relaxed text-[11px]">
                    Did uncropped photo fit, 90° rotation, AI scouting quotes, and 2-card PNG exports work cleanly on your phone?
                  </p>
                </div>
              </div>

              {/* Direct Feedback Action Bar */}
              <div className="pt-2 flex flex-col sm:flex-row items-center justify-between gap-3 p-4 rounded-xl bg-slate-950 border border-slate-800">
                <div className="space-y-0.5 text-center sm:text-left">
                  <div className="text-xs font-bold text-white font-mono">Ready to submit field notes?</div>
                  <div className="text-[11px] text-slate-400">Opens a pre-formatted email draft addressed directly to David.</div>
                </div>

                <button
                  type="button"
                  id="btn-send-beta-feedback-footer"
                  onClick={handleEmailFeedback}
                  className="w-full sm:w-auto flex items-center justify-center gap-2 px-5 py-2.5 bg-gradient-to-r from-amber-500 to-orange-500 hover:from-amber-400 hover:to-orange-400 text-slate-950 font-black text-xs rounded-xl shadow-lg transition active:scale-95 cursor-pointer font-mono"
                >
                  <Send className="w-3.5 h-3.5" />
                  <span>Submit Field Feedback</span>
                </button>
              </div>
            </div>

          </div>
        )}

        {/* TAB: PRIVACY & GOOGLE PLAY DATA SAFETY */}
        {activeTab === 'privacy' && (
          <div className="space-y-6 animate-in fade-in duration-150">
            {/* Header Banner */}
            <div className="p-4 rounded-xl bg-emerald-950/30 border border-emerald-500/30 flex items-start gap-3">
              <ShieldCheck className="w-5 h-5 text-emerald-400 shrink-0 mt-0.5" />
              <div className="space-y-1">
                <div className="flex items-center gap-2">
                  <h2 className="text-sm font-bold text-emerald-300 font-mono">
                    OFFICIAL PRIVACY POLICY & DATA SAFETY
                  </h2>
                  <span className="text-[10px] font-mono font-bold bg-emerald-500/20 text-emerald-300 border border-emerald-500/30 px-2 py-0.5 rounded-full">
                    Play Store Compliant
                  </span>
                </div>
                <p className="text-xs text-slate-300 leading-relaxed">
                  Clear, transparent disclosure of how device permissions and angler data are managed in LEDGEr. No secret tracking, no spot-sharing brokers.
                </p>
              </div>
            </div>

            {/* Public URL & Copy Card */}
            <div className="p-4 rounded-2xl bg-slate-900 border border-slate-800 flex flex-col sm:flex-row sm:items-center justify-between gap-3 shadow-lg">
              <div>
                <span className="text-[10px] font-mono font-bold text-slate-400 uppercase tracking-wider block">
                  Public Privacy Policy URL (for Google Play Console)
                </span>
                <span className="text-xs font-mono font-bold text-emerald-400 break-all">
                  {typeof window !== 'undefined' ? `${window.location.origin}/privacy` : 'https://ledgerfishing.com/privacy'}
                </span>
              </div>

              <div className="flex items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={handleCopyPrivacyUrl}
                  className="flex items-center gap-1.5 px-3 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-emerald-300 border border-emerald-500/30 font-bold text-xs shadow transition active:scale-95 cursor-pointer font-mono"
                >
                  {copiedPrivacyUrl ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5" />}
                  <span>{copiedPrivacyUrl ? 'URL Copied!' : 'Copy URL'}</span>
                </button>
                <a
                  href="/privacy"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="flex items-center gap-1 px-3 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-slate-950 font-bold text-xs shadow transition active:scale-95 font-mono"
                >
                  <span>Open Page</span>
                  <ExternalLink className="w-3.5 h-3.5" />
                </a>
              </div>
            </div>

            {/* Core Privacy Declarations */}
            <div className="space-y-3">
              <h3 className="text-xs font-mono font-bold uppercase tracking-wider text-slate-400 px-1">
                Permission Disclosures &amp; Scope
              </h3>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs font-mono">
                <div className="p-4 rounded-xl bg-slate-900/90 border border-slate-800 space-y-2">
                  <div className="flex items-center gap-2 text-cyan-400 font-bold">
                    <MapPin className="w-4 h-4" />
                    <span>Precise Location (GPS)</span>
                  </div>
                  <p className="text-slate-300 font-sans leading-relaxed text-[11px]">
                    Stamps latitude and longitude on your personal catch logs, matches nearby USGS river gauges, and verifies 50-mile map banking. Active strictly while using the app. <strong>Never tracked in background when closed.</strong>
                  </p>
                  <span className="inline-block text-[10px] bg-slate-950 text-emerald-400 px-2 py-0.5 rounded border border-emerald-500/20 font-bold">
                    ✓ Offline-First IndexedDB
                  </span>
                </div>

                <div className="p-4 rounded-xl bg-slate-900/90 border border-slate-800 space-y-2">
                  <div className="flex items-center gap-2 text-orange-400 font-bold">
                    <Camera className="w-4 h-4" />
                    <span>Camera, Photos &amp; EXIF</span>
                  </div>
                  <p className="text-slate-300 font-sans leading-relaxed text-[11px]">
                    Used solely when you take or attach a catch photo. Reads embedded EXIF GPS &amp; time locally before compressing under 500 KB on-device.
                  </p>
                  <span className="inline-block text-[10px] bg-slate-950 text-emerald-400 px-2 py-0.5 rounded border border-emerald-500/20 font-bold">
                    ✓ Zero Public Sharing
                  </span>
                </div>

                <div className="p-4 rounded-xl bg-slate-900/90 border border-slate-800 space-y-2">
                  <div className="flex items-center gap-2 text-emerald-400 font-bold">
                    <Cloud className="w-4 h-4" />
                    <span>Optional Google Sync</span>
                  </div>
                  <p className="text-slate-300 font-sans leading-relaxed text-[11px]">
                    Completely optional. When signed in with Google, your catch logs and compressed photos mirror privately to your own isolated Firebase account across devices.
                  </p>
                  <span className="inline-block text-[10px] bg-slate-950 text-emerald-400 px-2 py-0.5 rounded border border-emerald-500/20 font-bold">
                    ✓ Private Per-User UID
                  </span>
                </div>
              </div>
            </div>

            {/* Google Play Console Data Safety Mapping Guide */}
            <div className="p-5 rounded-2xl bg-slate-900/90 border border-slate-800 space-y-4 shadow-lg">
              <div className="flex items-center justify-between pb-2 border-b border-slate-800">
                <div className="flex items-center gap-2">
                  <ShieldCheck className="w-4 h-4 text-emerald-400" />
                  <h3 className="font-bold text-white font-mono text-sm">
                    Play Console Data Safety Form Cheat-Sheet
                  </h3>
                </div>
                <span className="text-[10px] font-mono font-bold bg-slate-800 text-slate-300 px-2 py-0.5 rounded">
                  For App Submission
                </span>
              </div>

              <div className="space-y-3 text-xs font-mono">
                <div className="p-3 rounded-xl bg-slate-950 border border-slate-800 space-y-1">
                  <div className="font-bold text-emerald-400">1. Does your app collect or share user data?</div>
                  <p className="text-slate-300 font-sans text-[11px] leading-relaxed">
                    Select <strong>Yes</strong> (for precise location, catch photos, and optional Google account email/UID used for cross-device cloud sync), and declare: <em>&quot;Data is stored offline-first on device with optional private user-isolated cloud backup for app functionality, and is never sold or shared with third-party data brokers or advertisers.&quot;</em>
                  </p>
                </div>

                <div className="p-3 rounded-xl bg-slate-950 border border-slate-800 space-y-1">
                  <div className="font-bold text-emerald-400">2. Is all user data collected by your app encrypted in transit?</div>
                  <p className="text-slate-300 font-sans text-[11px] leading-relaxed">
                    Select <strong>Yes</strong>. All telemetry requests (USGS, Open-Meteo) and optional Firebase Auth / Firestore / Cloud Storage sync use HTTPS/TLS 1.3 encryption.
                  </p>
                </div>

                <div className="p-3 rounded-xl bg-slate-950 border border-slate-800 space-y-1">
                  <div className="font-bold text-emerald-400">3. Do you provide a way for users to request data deletion?</div>
                  <p className="text-slate-300 font-sans text-[11px] leading-relaxed">
                    Select <strong>Yes</strong>. Users can delete individual catches (removed locally &amp; from cloud sync), wipe all local data via <em>&quot;Clear All Logs&quot;</em> and <em>&quot;Purge Banked Map Tiles&quot;</em>, sign out of Google Cloud, or email the developer for full cloud account deletion.
                  </p>
                </div>
              </div>
            </div>

            {/* Data Ownership & Export */}
            <div className="p-4 rounded-xl bg-slate-900 border border-slate-800 space-y-2 text-xs">
              <h4 className="font-bold text-white font-mono flex items-center gap-2">
                <Database className="w-4 h-4 text-sky-400" />
                <span>Angler Data Portability & Rights</span>
              </h4>
              <p className="text-slate-300 font-sans leading-relaxed">
                Your fishing logs belong to you. At any moment, you can export your entire database to standard CSV spreadsheet or JSON backup files, or delete all records with a single tap.
              </p>
            </div>

            {/* Google Play Store Graphics Download Section */}
            <div className="p-5 rounded-2xl bg-slate-900/90 border border-slate-800 space-y-4 shadow-lg font-mono">
              <div className="flex items-center justify-between pb-2 border-b border-slate-800">
                <div className="flex items-center gap-2">
                  <ExternalLink className="w-4 h-4 text-orange-400" />
                  <h3 className="font-bold text-white text-sm">
                    Store Graphics Pack (Direct Download)
                  </h3>
                </div>
                <span className="text-[10px] font-bold bg-orange-500/20 text-orange-300 border border-orange-500/30 px-2 py-0.5 rounded">
                  Ready for Console
                </span>
              </div>

              <p className="text-xs text-slate-300 font-sans leading-relaxed">
                Download the official pre-rendered high-resolution assets generated directly for your Google Play Store listing:
              </p>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {/* 512x512 Icon */}
                <div className="p-3 rounded-xl bg-slate-950 border border-slate-800 flex items-center justify-between gap-3">
                  <div className="flex items-center gap-3">
                    <img src="/icon-512.png" alt="512 Icon" className="w-10 h-10 rounded-xl border border-slate-700 object-cover" />
                    <div>
                      <div className="font-bold text-white text-xs">App Icon (512×512)</div>
                      <div className="text-[10px] text-slate-400">32-bit PNG • Transparent</div>
                    </div>
                  </div>
                  <a
                    href="/icon-512.png"
                    download="ledger-playstore-icon-512.png"
                    className="px-3 py-1.5 rounded-lg bg-orange-600 hover:bg-orange-500 text-slate-950 font-bold text-xs shadow transition active:scale-95 text-center"
                  >
                    Download
                  </a>
                </div>

                {/* 1024x500 Feature Graphic */}
                <div className="p-3 rounded-xl bg-slate-950 border border-slate-800 flex items-center justify-between gap-3">
                  <div className="flex items-center gap-3">
                    <img src="/feature-graphic.png" alt="Feature Graphic" className="w-14 h-8 rounded-lg border border-slate-700 object-cover" />
                    <div>
                      <div className="font-bold text-white text-xs">Feature Graphic (1024×500)</div>
                      <div className="text-[10px] text-slate-400">Official Store Banner PNG</div>
                    </div>
                  </div>
                  <a
                    href="/feature-graphic.png"
                    download="ledger-playstore-feature-graphic-1024x500.png"
                    className="px-3 py-1.5 rounded-lg bg-cyan-600 hover:bg-cyan-500 text-slate-950 font-bold text-xs shadow transition active:scale-95 text-center"
                  >
                    Download
                  </a>
                </div>
              </div>
            </div>
          </div>
        )}

        {/* TAB 3: APP INFO & SYSTEM SPECS */}
        {activeTab === 'info' && (
          <div className="space-y-6 animate-in fade-in duration-150">
            
            {/* About Narrative */}
            <div className="bg-slate-900/90 border border-slate-800 rounded-2xl p-5 sm:p-7 space-y-3 shadow-lg">
              <div className="flex items-center space-x-2.5 text-white font-bold text-base sm:text-lg">
                <Fish className="w-5 h-5 text-orange-400" />
                <h2 className="font-mono">About LEDGEr</h2>
              </div>
              <p className="text-sm sm:text-base text-slate-300 leading-relaxed">
                <strong className="text-white">LEDGEr</strong> is a clean, no-nonsense freshwater catfish ledger designed to record your catches quickly and accurately right from the deck. No social feeds, no ads, no public maps broadcasting your spots—just a private, offline-first digital ledger with optional Google Cloud sync to track your honey holes, heat maps, rigs, and river patterns with minimal taps.
              </p>
              <p className="text-xs sm:text-sm text-slate-400 leading-relaxed pt-1">
                Engineered for remote river canyons and reservoirs where cellular signals don&apos;t reach, hosted live at <strong className="text-orange-400 font-mono">ledgerfishing.com</strong>.
              </p>
            </div>

            {/* System Architecture Specs */}
            <div className="space-y-3">
              <h2 className="text-xs font-mono font-bold uppercase tracking-wider text-slate-400 px-1">
                Technical Architecture &amp; Performance Specs
              </h2>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5 text-xs font-mono">
                <div className="p-4 rounded-xl bg-slate-900/80 border border-slate-800 space-y-1.5">
                  <div className="flex items-center gap-2 text-sky-400 font-bold">
                    <Waves className="w-4 h-4" />
                    <span>USGS Water Services REST API</span>
                  </div>
                  <p className="text-slate-400 font-sans leading-relaxed">
                    Queries the nearest USGS hydrologic stream monitoring station based on vessel coordinates, streaming real-time CFS discharge and gage height.
                  </p>
                </div>

                <div className="p-4 rounded-xl bg-slate-900/80 border border-slate-800 space-y-1.5">
                  <div className="flex items-center gap-2 text-amber-400 font-bold">
                    <Gauge className="w-4 h-4" />
                    <span>Open-Meteo MSL Barometric &amp; Solunar</span>
                  </div>
                  <p className="text-slate-400 font-sans leading-relaxed">
                    Computes Mean Sea Level (MSL) atmospheric pressure in inHg, 3-hour front deltas, and astronomical Solunar feed windows with interactive Barometer &amp; Moon guides.
                  </p>
                </div>

                <div className="p-4 rounded-xl bg-slate-900/80 border border-slate-800 space-y-1.5">
                  <div className="flex items-center gap-2 text-orange-400 font-bold">
                    <Crosshair className="w-4 h-4" />
                    <span>Photo EXIF GPS &amp; Map Pin Picker</span>
                  </div>
                  <p className="text-slate-400 font-sans leading-relaxed">
                    Client-side EXIF parser extracts embedded GPS and capture time before photo compression, paired with a live-GPS guard and interactive satellite crosshair picker.
                  </p>
                </div>

                <div className="p-4 rounded-xl bg-slate-900/80 border border-slate-800 space-y-1.5">
                  <div className="flex items-center gap-2 text-amber-300 font-bold">
                    <Flame className="w-4 h-4" />
                    <span>Thermal Heat Map &amp; 5 Base Layers</span>
                  </div>
                  <p className="text-slate-400 font-sans leading-relaxed">
                    Custom canvas thermal heat map overlay with adjustable coverage radius, river corridor interpolation, opacity, and 5 switchable satellite/nautical/topo base layers.
                  </p>
                </div>

                <div className="p-4 rounded-xl bg-slate-900/80 border border-slate-800 space-y-1.5">
                  <div className="flex items-center gap-2 text-cyan-400 font-bold">
                    <Satellite className="w-4 h-4" />
                    <span>50-Mile Offline CacheStorage</span>
                  </div>
                  <p className="text-slate-400 font-sans leading-relaxed">
                    Distance-aware browser CacheStorage banking satellite imagery tiles locally across a 50-mile statute radius from your verified launch ramp GPS.
                  </p>
                </div>

                <div className="p-4 rounded-xl bg-slate-900/80 border border-slate-800 space-y-1.5">
                  <div className="flex items-center gap-2 text-emerald-400 font-bold">
                    <Database className="w-4 h-4" />
                    <span>IndexedDB + Persistent Storage API</span>
                  </div>
                  <p className="text-slate-400 font-sans leading-relaxed">
                    Full catch ledger and &lt;500 KB compressed binary photos stored in IndexedDB with zero 5 MB localStorage cap, OS eviction protection, and auto-repair.
                  </p>
                </div>

                <div className="p-4 rounded-xl bg-slate-900/80 border border-slate-800 space-y-1.5">
                  <div className="flex items-center gap-2 text-purple-400 font-bold">
                    <Cloud className="w-4 h-4" />
                    <span>Private Google Cloud Sync (Optional)</span>
                  </div>
                  <p className="text-slate-400 font-sans leading-relaxed">
                    Optional Firebase Auth, Firestore, and Cloud Storage mirror your logs and photos privately across phone and desktop with strict per-user isolation and daily quota protection.
                  </p>
                </div>

                <div className="p-4 rounded-xl bg-slate-900/80 border border-slate-800 space-y-1.5">
                  <div className="flex items-center gap-2 text-lime-400 font-bold">
                    <Sparkles className="w-4 h-4" />
                    <span>Bait Normalizer &amp; AI Card Studio</span>
                  </div>
                  <p className="text-slate-400 font-sans leading-relaxed">
                    Standardizes free-form bait entries for pattern analytics, and pairs uncropped 1080×1500 trophy card canvas export with Gemini-powered angler scouting quotes.
                  </p>
                </div>
              </div>
            </div>

            {/* Version 2.7.0 Changelog Highlights */}
            <div className="p-5 rounded-2xl bg-slate-900/90 border border-slate-800 space-y-3 shadow-lg">
              <div className="flex items-center justify-between pb-2 border-b border-slate-800">
                <div className="flex items-center gap-2">
                  <Sparkles className="w-4 h-4 text-orange-400" />
                  <h3 className="font-bold text-white font-mono text-sm">Version 2.7.0 Changelog Highlights</h3>
                </div>
                <span className="text-[10px] font-mono font-bold bg-amber-500/20 text-amber-300 border border-amber-500/40 px-2 py-0.5 rounded">
                  Current Release • Precision &amp; Sync
                </span>
              </div>

              <ul className="space-y-2 text-xs text-slate-300 font-sans">
                <li className="flex items-start gap-2">
                  <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0 mt-0.5" />
                  <span><strong>Photo EXIF GPS &amp; Timestamp Auto-Detection:</strong> Automatically extracts embedded river GPS coordinates and capture time from uploaded catch photos before compression (with 1-tap relocation offer in Catch Detail).</span>
                </li>
                <li className="flex items-start gap-2">
                  <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0 mt-0.5" />
                  <span><strong>Interactive Map Pin Picker &amp; Relocator:</strong> Aim a satellite crosshair to pick exact catch spots while logging (preserving form fields) or relocate existing pins via <em>Move Pin on Map</em>.</span>
                </li>
                <li className="flex items-start gap-2">
                  <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0 mt-0.5" />
                  <span><strong>Full Inline Catch Editing &amp; Repeat Logging:</strong> Edit species, weight, length, boat/bank mode, date/time, tactical setup, field notes, and photos (add, replace, rotate 90°, remove), plus 1-tap <em>Log Another Fish Here</em>.</span>
                </li>
                <li className="flex items-start gap-2">
                  <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0 mt-0.5" />
                  <span><strong>Live GPS Verification &amp; Stale-GPS Guard:</strong> Displays clear location source badges (CURRENT GPS, MAP SPOT, PHOTO GPS, CUSTOM SPOT) and warns if live GPS hasn&apos;t locked yet so stale coordinates are never silently stamped.</span>
                </li>
                <li className="flex items-start gap-2">
                  <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0 mt-0.5" />
                  <span><strong>Google Account Multi-Device Cloud Sync &amp; Storage Upgrade:</strong> Full IndexedDB catch ledger migration, OS Persistent Storage Protection meter, private Firebase Firestore + Cloud Storage photo offloading, and daily quota protection.</span>
                </li>
                <li className="flex items-start gap-2">
                  <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0 mt-0.5" />
                  <span><strong>Catch GPS Thermal Heat Map &amp; 5 Map Base Layers:</strong> Live density overlay with Norm/Wide/Ultra spread, connected river corridors, opacity controls, and Hybrid Satellite / Nautical / Dark / Topo / ESRI views.</span>
                </li>
                <li className="flex items-start gap-2">
                  <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0 mt-0.5" />
                  <span><strong>Trophy Card Studio &amp; Showcase Theater:</strong> 100% uncropped aspect-ratio locked photo fit with ambient backdrop, 90° rotation, swipeable Deck Filmstrip, Theater Mode, Gemini AI scouting quotes, and clean 1080×1500 PNG exports via same-origin photo proxy.</span>
                </li>
                <li className="flex items-start gap-2">
                  <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0 mt-0.5" />
                  <span><strong>Interactive Barometer &amp; Lunar Master Guides:</strong> Tap Pressure or Moon directly in the live ticker to inspect bite timing dials and phase breakdowns alongside USGS streamflow &amp; Today&apos;s Tactical Gameplan.</span>
                </li>
                <li className="flex items-start gap-2">
                  <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0 mt-0.5" />
                  <span><strong>Tactical Pattern Analytics, 50-Mile Map Banking &amp; Android Back Gestures:</strong> Multi-factor rig/bait/flow/pressure matrices, distance-aware offline tile caching, and native Android back-button modal handling.</span>
                </li>
              </ul>
            </div>

          </div>
        )}

        {/* Creator Credits & Footer */}
        <div className="bg-slate-900/95 border border-slate-800 rounded-2xl p-5 sm:p-6 text-center space-y-3">
          <div className="flex items-center justify-center space-x-2 text-slate-400 text-xs font-mono">
            <Ship className="w-4 h-4 text-orange-400" />
            <span>AUTHENTIC RIVER CRAFT</span>
          </div>

          <p className="text-sm font-semibold text-white">
            Engineered for anglers from the deck of <span className="text-orange-400 font-bold">BIGGUY_littleboat</span>.
          </p>

          <p className="text-xs text-slate-400 max-w-md mx-auto">
            Built for small-boat catfishermen, multi-species river explorers, and bait gatherers navigating moving water.
          </p>

          <div className="pt-2 flex justify-center gap-3">
            <button
              type="button"
              onClick={onClose}
              className="px-6 py-2.5 bg-orange-500 hover:bg-orange-400 text-slate-950 font-bold text-xs rounded-xl shadow-lg transition-transform active:scale-95 cursor-pointer font-mono"
            >
              Return to Deck Console
            </button>
          </div>
        </div>

      </div>
    </div>
  );
};

export default AboutModal;

