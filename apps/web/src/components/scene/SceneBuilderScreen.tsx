'use client';

import { useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';

/* ------------------------------------------------------------------ */
/*  Types                                                              */
/* ------------------------------------------------------------------ */

interface HDRIEnvironment {
  id: string;
  label: string;
  thumbnail: string;
  category: 'studio' | 'outdoor' | 'urban' | 'fantasy' | 'interior';
}

interface PropItem {
  id: string;
  label: string;
  category: 'furniture' | 'nature' | 'tech' | 'decor' | 'vehicle';
  icon: string;
}

interface WeatherEffect {
  id: string;
  label: string;
  icon: string;
  active: boolean;
}

interface SceneBuilderScreenProps {
  onHDRISelect?: (id: string) => void;
  onTimeChange?: (hour: number) => void;
  onPropDrag?: (propId: string) => void;
  onWeatherToggle?: (id: string, active: boolean) => void;
  onCopilotMessage?: (message: string) => void;
}

/* ------------------------------------------------------------------ */
/*  Data                                                               */
/* ------------------------------------------------------------------ */

const HDRI_ENVIRONMENTS: HDRIEnvironment[] = [
  { id: 'studio-soft', label: 'Soft Studio', thumbnail: '/hdri/studio-soft.jpg', category: 'studio' },
  { id: 'studio-dramatic', label: 'Dramatic Light', thumbnail: '/hdri/studio-dramatic.jpg', category: 'studio' },
  { id: 'studio-neon', label: 'Neon Studio', thumbnail: '/hdri/studio-neon.jpg', category: 'studio' },
  { id: 'outdoor-park', label: 'City Park', thumbnail: '/hdri/outdoor-park.jpg', category: 'outdoor' },
  { id: 'outdoor-beach', label: 'Sunset Beach', thumbnail: '/hdri/outdoor-beach.jpg', category: 'outdoor' },
  { id: 'outdoor-mountain', label: 'Mountain Peak', thumbnail: '/hdri/outdoor-mountain.jpg', category: 'outdoor' },
  { id: 'urban-street', label: 'Neon Street', thumbnail: '/hdri/urban-street.jpg', category: 'urban' },
  { id: 'urban-rooftop', label: 'Rooftop', thumbnail: '/hdri/urban-rooftop.jpg', category: 'urban' },
  { id: 'urban-alley', label: 'Cyberpunk Alley', thumbnail: '/hdri/urban-alley.jpg', category: 'urban' },
  { id: 'fantasy-void', label: 'Void Space', thumbnail: '/hdri/fantasy-void.jpg', category: 'fantasy' },
  { id: 'fantasy-crystal', label: 'Crystal Cave', thumbnail: '/hdri/fantasy-crystal.jpg', category: 'fantasy' },
  { id: 'interior-loft', label: 'Modern Loft', thumbnail: '/hdri/interior-loft.jpg', category: 'interior' },
  { id: 'interior-cafe', label: 'Coffee Shop', thumbnail: '/hdri/interior-cafe.jpg', category: 'interior' },
  { id: 'interior-gallery', label: 'Art Gallery', thumbnail: '/hdri/interior-gallery.jpg', category: 'interior' },
];

const SCENE_PROPS: PropItem[] = [
  { id: 'chair-modern', label: 'Modern Chair', category: 'furniture', icon: '🪑' },
  { id: 'table-round', label: 'Round Table', category: 'furniture', icon: '🪑' },
  { id: 'sofa-lounge', label: 'Lounge Sofa', category: 'furniture', icon: '🛋️' },
  { id: 'tree-oak', label: 'Oak Tree', category: 'nature', icon: '🌳' },
  { id: 'plant-potted', label: 'Potted Plant', category: 'nature', icon: '🪴' },
  { id: 'rock-cluster', label: 'Rock Cluster', category: 'nature', icon: '🪨' },
  { id: 'laptop-open', label: 'Laptop', category: 'tech', icon: '💻' },
  { id: 'phone-stand', label: 'Phone Stand', category: 'tech', icon: '📱' },
  { id: 'lamp-floor', label: 'Floor Lamp', category: 'decor', icon: '🪔' },
  { id: 'frame-art', label: 'Art Frame', category: 'decor', icon: '🖼️' },
  { id: 'car-sedan', label: 'Sedan', category: 'vehicle', icon: '🚗' },
  { id: 'bike-cycle', label: 'Bicycle', category: 'vehicle', icon: '🚲' },
];

const WEATHER_EFFECTS: WeatherEffect[] = [
  { id: 'rain', label: 'Rain', icon: '🌧️', active: false },
  { id: 'snow', label: 'Snow', icon: '❄️', active: false },
  { id: 'fog', label: 'Fog', icon: '🌫️', active: false },
  { id: 'particles', label: 'Particles', icon: '✨', active: false },
];

const HDRI_CATEGORIES = ['all', 'studio', 'outdoor', 'urban', 'fantasy', 'interior'] as const;

const TIME_LABELS: Record<number, string> = { 5: 'Dawn', 8: 'Morning', 12: 'Noon', 17: 'Sunset', 20: 'Dusk', 23: 'Night' };

/* ------------------------------------------------------------------ */
/*  Time of Day Slider                                                 */
/* ------------------------------------------------------------------ */

function TimeOfDaySlider({ hour, onChange }: { hour: number; onChange: (h: number) => void }) {
  const closest = Object.entries(TIME_LABELS).reduce((best, [h, _]) =>
    Math.abs(Number(h) - hour) < Math.abs(Number(best[0]) - hour) ? [h, _] : best
  );
  const gradients: Record<number, string> = {
    5: 'from-indigo-900 via-orange-800 to-amber-600',
    8: 'from-sky-700 via-sky-400 to-amber-300',
    12: 'from-sky-400 via-sky-300 to-white',
    17: 'from-indigo-700 via-orange-500 to-amber-400',
    20: 'from-indigo-900 via-purple-800 to-orange-700',
    23: 'from-slate-950 via-indigo-950 to-slate-900',
  };

  // Approximate gradient from hour
  const pct = ((hour - 4) / 20) * 100;

  return (
    <div className="space-y-2">
      <div className="flex items-center justify-between">
        <span className="font-[Manrope] text-[9px] uppercase tracking-[0.15em] font-bold text-slate-500">
          Time of Day
        </span>
        <span className="text-[10px] font-mono tabular-nums text-slate-400">
          {String(hour).padStart(2, '0')}:00 &middot; {closest[1]}
        </span>
      </div>
      {/* Sky gradient preview */}
      <div className="h-3 rounded-full bg-gradient-to-r from-indigo-950 via-sky-400 via-amber-400 via-orange-500 to-indigo-950 opacity-60" />
      <input
        type="range"
        min={4}
        max={24}
        step={1}
        value={hour}
        onChange={(e) => onChange(Number(e.target.value))}
        className="w-full h-1.5 appearance-none rounded-full bg-white/[0.04] cursor-pointer
          [&::-webkit-slider-thumb]:appearance-none [&::-webkit-slider-thumb]:w-3.5 [&::-webkit-slider-thumb]:h-3.5
          [&::-webkit-slider-thumb]:rounded-full [&::-webkit-slider-thumb]:bg-[#0A0E17]
          [&::-webkit-slider-thumb]:border-2 [&::-webkit-slider-thumb]:border-[#F59E0B]
          [&::-webkit-slider-thumb]:shadow-[0_0_10px_rgba(245,158,11,0.4)]
          [&::-webkit-slider-thumb]:cursor-grab [&::-webkit-slider-thumb]:active:cursor-grabbing"
        aria-label="Time of day"
      />
      <div className="flex justify-between text-[7px] text-slate-700 uppercase tracking-wider">
        <span>Dawn</span><span>Morning</span><span>Noon</span><span>Sunset</span><span>Night</span>
      </div>
    </div>
  );
}

/* ------------------------------------------------------------------ */
/*  Main Component                                                     */
/* ------------------------------------------------------------------ */

export default function SceneBuilderScreen({
  onHDRISelect,
  onTimeChange,
  onPropDrag,
  onWeatherToggle,
  onCopilotMessage,
}: SceneBuilderScreenProps) {
  const [activeTab, setActiveTab] = useState<'environment' | 'props' | 'lighting'>('environment');
  const [hdriCategory, setHdriCategory] = useState<string>('all');
  const [selectedHDRI, setSelectedHDRI] = useState<string | null>(null);
  const [propCategory, setPropCategory] = useState<string>('all');
  const [timeOfDay, setTimeOfDay] = useState(12);
  const [weather, setWeather] = useState<WeatherEffect[]>(WEATHER_EFFECTS);
  const [copilotOpen, setCopilotOpen] = useState(false);
  const [copilotInput, setCopilotInput] = useState('');
  const [copilotMessages, setCopilotMessages] = useState<Array<{ role: 'user' | 'ai'; text: string }>>([]);

  const filteredHDRI = hdriCategory === 'all'
    ? HDRI_ENVIRONMENTS
    : HDRI_ENVIRONMENTS.filter((h) => h.category === hdriCategory);

  const propCategories = ['all', ...new Set(SCENE_PROPS.map((p) => p.category))];
  const filteredProps = propCategory === 'all'
    ? SCENE_PROPS
    : SCENE_PROPS.filter((p) => p.category === propCategory);

  const toggleWeather = (id: string) => {
    setWeather((prev) =>
      prev.map((w) => w.id === id ? { ...w, active: !w.active } : w)
    );
    const effect = weather.find((w) => w.id === id);
    if (effect) onWeatherToggle?.(id, !effect.active);
  };

  const sendCopilotMessage = () => {
    if (!copilotInput.trim()) return;
    setCopilotMessages((prev) => [...prev, { role: 'user', text: copilotInput }]);
    onCopilotMessage?.(copilotInput);
    // Simulate AI response
    setTimeout(() => {
      setCopilotMessages((prev) => [
        ...prev,
        { role: 'ai', text: `Setting up scene: "${copilotInput}". Generating environment...` },
      ]);
    }, 800);
    setCopilotInput('');
  };

  const tabs = [
    { id: 'environment' as const, label: 'Environment', icon: (
      <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><circle cx="12" cy="12" r="10"/><path d="M2 12h20"/><path d="M12 2a15.3 15.3 0 0 1 4 10 15.3 15.3 0 0 1-4 10 15.3 15.3 0 0 1-4-10 15.3 15.3 0 0 1 4-10z"/></svg>
    )},
    { id: 'props' as const, label: 'Props', icon: (
      <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M21 16V8a2 2 0 0 0-1-1.73l-7-4a2 2 0 0 0-2 0l-7 4A2 2 0 0 0 3 8v8a2 2 0 0 0 1 1.73l7 4a2 2 0 0 0 2 0l7-4A2 2 0 0 0 21 16z"/></svg>
    )},
    { id: 'lighting' as const, label: 'Lighting', icon: (
      <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><circle cx="12" cy="12" r="5"/><line x1="12" y1="1" x2="12" y2="3"/><line x1="12" y1="21" x2="12" y2="23"/><line x1="4.22" y1="4.22" x2="5.64" y2="5.64"/><line x1="18.36" y1="18.36" x2="19.78" y2="19.78"/><line x1="1" y1="12" x2="3" y2="12"/><line x1="21" y1="12" x2="23" y2="12"/><line x1="4.22" y1="19.78" x2="5.64" y2="18.36"/><line x1="18.36" y1="5.64" x2="19.78" y2="4.22"/></svg>
    )},
  ];

  return (
    <section className="h-full flex flex-col space-y-5">
      {/* Section Title */}
      <h3 className="font-[Manrope] text-xs font-black uppercase tracking-[0.2em] text-slate-300">
        Scene Builder
      </h3>

      {/* Tab Navigation */}
      <div className="flex gap-1 p-1 rounded-xl bg-white/[0.03] border border-white/[0.05]">
        {tabs.map((tab) => (
          <motion.button
            key={tab.id}
            whileTap={{ scale: 0.97 }}
            onClick={() => setActiveTab(tab.id)}
            className={`flex-1 flex items-center justify-center gap-1.5 py-2 rounded-lg text-[10px] font-[Manrope] font-bold uppercase tracking-wider transition-all ${
              activeTab === tab.id
                ? 'bg-[#6366F1]/15 text-[#6366F1] border border-[#6366F1]/20'
                : 'text-slate-500 hover:text-slate-400 hover:bg-white/[0.03] border border-transparent'
            }`}
          >
            {tab.icon}
            {tab.label}
          </motion.button>
        ))}
      </div>

      {/* Tab Content */}
      <AnimatePresence mode="wait">
        {/* Environment Tab */}
        {activeTab === 'environment' && (
          <motion.div
            key="environment"
            initial={{ opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -8 }}
            className="space-y-4 flex-1 overflow-y-auto"
          >
            {/* HDRI Category Filter */}
            <div className="flex gap-1.5 flex-wrap">
              {HDRI_CATEGORIES.map((cat) => (
                <button
                  key={cat}
                  onClick={() => setHdriCategory(cat)}
                  className={`px-2.5 py-1 rounded-lg text-[9px] font-[Manrope] font-bold uppercase tracking-wider transition-all ${
                    hdriCategory === cat
                      ? 'bg-[#6366F1]/15 text-[#6366F1] border border-[#6366F1]/25'
                      : 'text-slate-600 hover:text-slate-400 border border-transparent'
                  }`}
                >
                  {cat}
                </button>
              ))}
            </div>

            {/* HDRI Grid */}
            <div className="grid grid-cols-2 gap-2">
              {filteredHDRI.map((hdri, i) => {
                const isSelected = selectedHDRI === hdri.id;
                return (
                  <motion.button
                    key={hdri.id}
                    initial={{ opacity: 0, scale: 0.95 }}
                    animate={{ opacity: 1, scale: 1 }}
                    transition={{ delay: i * 0.03 }}
                    whileHover={{ scale: 1.03 }}
                    whileTap={{ scale: 0.97 }}
                    onClick={() => { setSelectedHDRI(hdri.id); onHDRISelect?.(hdri.id); }}
                    className={`relative aspect-[4/3] rounded-xl overflow-hidden border transition-all group ${
                      isSelected
                        ? 'border-[#6366F1]/50 shadow-[0_0_16px_rgba(99,102,241,0.2)]'
                        : 'border-white/[0.05] hover:border-white/[0.12]'
                    }`}
                  >
                    {/* Placeholder gradient for HDRI thumbnail */}
                    <div className={`absolute inset-0 bg-gradient-to-br ${
                      hdri.category === 'studio' ? 'from-slate-800 to-slate-700' :
                      hdri.category === 'outdoor' ? 'from-green-900 to-sky-800' :
                      hdri.category === 'urban' ? 'from-purple-900 to-pink-800' :
                      hdri.category === 'fantasy' ? 'from-violet-900 to-cyan-800' :
                      'from-amber-900 to-orange-800'
                    }`} />
                    {/* Hover preview overlay */}
                    <div className="absolute inset-0 bg-black/40 opacity-0 group-hover:opacity-100 transition-opacity flex items-center justify-center">
                      <span className="text-[10px] font-medium text-white/80 bg-black/50 px-2 py-1 rounded-md backdrop-blur-sm">
                        Preview 3D
                      </span>
                    </div>
                    {/* Label */}
                    <div className="absolute bottom-0 left-0 right-0 p-2 bg-gradient-to-t from-black/70 to-transparent">
                      <p className="text-[9px] font-[Manrope] font-bold text-white/80 uppercase tracking-wider">{hdri.label}</p>
                    </div>
                    {/* Selected indicator */}
                    {isSelected && (
                      <div className="absolute top-2 right-2 w-5 h-5 rounded-full bg-[#6366F1] flex items-center justify-center">
                        <svg width="10" height="10" viewBox="0 0 24 24" fill="none" stroke="white" strokeWidth="3"><polyline points="20 6 9 17 4 12" /></svg>
                      </div>
                    )}
                  </motion.button>
                );
              })}
            </div>
          </motion.div>
        )}

        {/* Props Tab */}
        {activeTab === 'props' && (
          <motion.div
            key="props"
            initial={{ opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -8 }}
            className="space-y-4 flex-1 overflow-y-auto"
          >
            {/* Prop Category Filter */}
            <div className="flex gap-1.5 flex-wrap">
              {propCategories.map((cat) => (
                <button
                  key={cat}
                  onClick={() => setPropCategory(cat)}
                  className={`px-2.5 py-1 rounded-lg text-[9px] font-[Manrope] font-bold uppercase tracking-wider transition-all ${
                    propCategory === cat
                      ? 'bg-[#06B6D4]/15 text-[#06B6D4] border border-[#06B6D4]/25'
                      : 'text-slate-600 hover:text-slate-400 border border-transparent'
                  }`}
                >
                  {cat}
                </button>
              ))}
            </div>

            {/* Draggable Props Grid */}
            <div className="grid grid-cols-3 gap-2">
              {filteredProps.map((prop, i) => (
                <motion.div
                  key={prop.id}
                  initial={{ opacity: 0, scale: 0.9 }}
                  animate={{ opacity: 1, scale: 1 }}
                  transition={{ delay: i * 0.03 }}
                  whileHover={{ y: -2, scale: 1.03 }}
                  whileTap={{ scale: 0.95 }}
                  draggable
                  onDragStart={() => onPropDrag?.(prop.id)}
                  className="p-3 rounded-xl bg-white/[0.02] border border-white/[0.05] hover:border-white/[0.12] hover:bg-white/[0.04] cursor-grab active:cursor-grabbing text-center transition-all"
                >
                  <div className="text-xl mb-1">{prop.icon}</div>
                  <p className="text-[8px] font-[Manrope] font-bold text-slate-500 uppercase tracking-wider">{prop.label}</p>
                </motion.div>
              ))}
            </div>

            <p className="text-[9px] text-slate-600 text-center italic">
              Drag props into the 3D viewport
            </p>
          </motion.div>
        )}

        {/* Lighting Tab */}
        {activeTab === 'lighting' && (
          <motion.div
            key="lighting"
            initial={{ opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -8 }}
            className="space-y-6 flex-1"
          >
            {/* Time of Day */}
            <TimeOfDaySlider
              hour={timeOfDay}
              onChange={(h) => { setTimeOfDay(h); onTimeChange?.(h); }}
            />

            {/* Weather Effects */}
            <div className="space-y-3">
              <span className="font-[Manrope] text-[9px] uppercase tracking-[0.15em] font-bold text-slate-500">
                Weather Effects
              </span>
              <div className="grid grid-cols-2 gap-2">
                {weather.map((effect) => (
                  <motion.button
                    key={effect.id}
                    whileTap={{ scale: 0.95 }}
                    onClick={() => toggleWeather(effect.id)}
                    className={`flex items-center gap-2 p-3 rounded-xl border transition-all ${
                      effect.active
                        ? 'bg-[#06B6D4]/10 border-[#06B6D4]/30 text-[#06B6D4]'
                        : 'bg-white/[0.02] border-white/[0.05] text-slate-500 hover:bg-white/[0.04]'
                    }`}
                  >
                    <span className="text-base">{effect.icon}</span>
                    <span className="text-[10px] font-[Manrope] font-bold uppercase tracking-wider">{effect.label}</span>
                    {effect.active && (
                      <motion.div
                        layoutId={`weather-${effect.id}`}
                        className="ml-auto w-1.5 h-1.5 rounded-full bg-[#06B6D4] shadow-[0_0_6px_rgba(6,182,212,0.8)]"
                      />
                    )}
                  </motion.button>
                ))}
              </div>
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* AI Scene Copilot Toggle */}
      <motion.button
        whileHover={{ scale: 1.02 }}
        whileTap={{ scale: 0.98 }}
        onClick={() => setCopilotOpen(!copilotOpen)}
        className="w-full flex items-center justify-center gap-2 py-2.5 rounded-xl bg-gradient-to-r from-[#6366F1]/10 to-[#06B6D4]/10 border border-[#6366F1]/20 text-[10px] font-[Manrope] font-bold uppercase tracking-wider text-[#6366F1] hover:border-[#6366F1]/40 transition-all"
      >
        <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
          <path d="M12 2a2 2 0 0 1 2 2c0 .74-.4 1.39-1 1.73V7h1a7 7 0 0 1 7 7h1a1 1 0 0 1 1 1v3a1 1 0 0 1-1 1h-1.07A7.001 7.001 0 0 1 8 18H7a1 1 0 0 1-1-1v-3a1 1 0 0 1 1-1h1a5 5 0 0 1 5-5V5.73c-.6-.34-1-.99-1-1.73a2 2 0 0 1 2-2z" />
        </svg>
        AI Scene Copilot
        {copilotOpen ? ' (Close)' : ''}
      </motion.button>

      {/* Copilot Chat Panel (inline) */}
      <AnimatePresence>
        {copilotOpen && (
          <motion.div
            initial={{ height: 0, opacity: 0 }}
            animate={{ height: 'auto', opacity: 1 }}
            exit={{ height: 0, opacity: 0 }}
            transition={{ type: 'spring', stiffness: 300, damping: 30 }}
            className="overflow-hidden"
          >
            <div className="glass-panel p-4 space-y-3">
              {/* Messages */}
              <div className="max-h-[200px] overflow-y-auto space-y-2">
                {copilotMessages.length === 0 && (
                  <p className="text-[10px] text-slate-600 text-center py-4 italic">
                    Try: &quot;Put my avatar in a coffee shop&quot;
                  </p>
                )}
                {copilotMessages.map((msg, i) => (
                  <div key={i} className={`flex ${msg.role === 'user' ? 'justify-end' : 'justify-start'}`}>
                    <div className={`max-w-[85%] px-3 py-2 rounded-xl text-xs ${
                      msg.role === 'user'
                        ? 'bg-[#6366F1]/20 text-slate-200 rounded-br-sm'
                        : 'bg-white/[0.05] text-slate-300 rounded-bl-sm'
                    }`}>
                      {msg.text}
                    </div>
                  </div>
                ))}
              </div>
              {/* Input */}
              <div className="flex gap-2">
                <input
                  type="text"
                  value={copilotInput}
                  onChange={(e) => setCopilotInput(e.target.value)}
                  onKeyDown={(e) => e.key === 'Enter' && sendCopilotMessage()}
                  placeholder="Describe a scene..."
                  className="flex-1 bg-white/[0.03] border border-white/[0.08] rounded-lg px-3 py-2 text-xs text-slate-200 placeholder:text-slate-600 focus:outline-none focus:border-[#6366F1]/40"
                />
                <motion.button
                  whileTap={{ scale: 0.9 }}
                  onClick={sendCopilotMessage}
                  className="px-3 py-2 rounded-lg bg-[#6366F1] text-white text-xs font-medium"
                >
                  <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                    <line x1="22" y1="2" x2="11" y2="13" /><polygon points="22 2 15 22 11 13 2 9 22 2" />
                  </svg>
                </motion.button>
              </div>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </section>
  );
}
