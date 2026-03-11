/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useEffect, useRef, useCallback } from 'react';
import { 
  Play, 
  Trophy, 
  X, 
  Volume2, 
  VolumeX, 
  Pause, 
  RotateCcw, 
  Home, 
  Heart, 
  Star, 
  Timer,
  Trash2
} from 'lucide-react';
import confetti from 'canvas-confetti';
import { motion, AnimatePresence } from 'motion/react';

// --- Types ---

type Screen = 'HOME' | 'GAME' | 'LEADERBOARD' | 'GAMEOVER';

interface GameObject {
  id: number;
  x: number;
  y: number;
  type: 'fruit' | 'bomb' | 'coin' | 'stopwatch';
  subType: string;
  speed: number;
  points: number;
  size: number;
}

interface LeaderboardEntry {
  name: string;
  score: number;
  date: string;
}

// --- Constants ---

const GAME_WIDTH = 800; // Virtual width
const GAME_HEIGHT = 600; // Virtual height
const BASKET_WIDTH = 120;
const BASKET_HEIGHT = 80;
const INITIAL_TIMER = 60;
const INITIAL_LIVES = 3;

const FRUITS = [
  { name: 'Apple', points: 5, icon: '🍎' },
  { name: 'Banana', points: 7, icon: '🍌' },
  { name: 'Strawberry', points: 10, icon: '🍓' },
  { name: 'Grapes', points: 8, icon: '🍇' },
  { name: 'Pineapple', points: 12, icon: '🍍' },
  { name: 'Watermelon', points: 15, icon: '🍉' },
];

// --- Components ---

export default function App() {
  const [screen, setScreen] = useState<Screen>('HOME');
  const [objects, setObjects] = useState<GameObject[]>([]);
  const [basketX, setBasketX] = useState(GAME_WIDTH / 2 - BASKET_WIDTH / 2);
  const [score, setScore] = useState(0);
  const [lives, setLives] = useState(INITIAL_LIVES);
  const [timeLeft, setTimeLeft] = useState(INITIAL_TIMER);
  const [isPaused, setIsPaused] = useState(false);
  const [isMuted, setIsMuted] = useState(false);
  const [leaderboard, setLeaderboard] = useState<LeaderboardEntry[]>([]);
  const [playerName, setPlayerName] = useState('');
  
  // Game state refs for logic
  const gameLoopRef = useRef<number | null>(null);
  const lastSpawnTimeRef = useRef(0);
  const spawnIntervalRef = useRef(1000);
  const speedMultiplierRef = useRef(1);
  const nextIdRef = useRef(0);
  const basketXRef = useRef(GAME_WIDTH / 2 - BASKET_WIDTH / 2);
  const objectsRef = useRef<GameObject[]>([]);

  // Audio refs (using public URLs for demo)
  const bgMusicRef = useRef<HTMLAudioElement | null>(null);
  const catchSoundRef = useRef<HTMLAudioElement | null>(null);
  const bombSoundRef = useRef<HTMLAudioElement | null>(null);
  const coinSoundRef = useRef<HTMLAudioElement | null>(null);
  const gameOverSoundRef = useRef<HTMLAudioElement | null>(null);

  // Load leaderboard
  useEffect(() => {
    const saved = localStorage.getItem('fruit_catcher_leaderboard');
    if (saved) setLeaderboard(JSON.parse(saved));
  }, []);

  // Audio initialization
  useEffect(() => {
    bgMusicRef.current = new Audio('https://cdn.pixabay.com/audio/2022/01/18/audio_d0a13f69d2.mp3');
    bgMusicRef.current.loop = true;
    catchSoundRef.current = new Audio('https://assets.mixkit.co/sfx/preview/mixkit-positive-interface-click-1112.mp3');
    bombSoundRef.current = new Audio('https://assets.mixkit.co/sfx/preview/mixkit-explosion-with-debris-2188.mp3');
    coinSoundRef.current = new Audio('https://assets.mixkit.co/sfx/preview/mixkit-magic-marimba-notification-212.mp3');
    gameOverSoundRef.current = new Audio('https://assets.mixkit.co/sfx/preview/mixkit-funny-fail-low-tone-2856.mp3');
  }, []);

  useEffect(() => {
    if (bgMusicRef.current) {
      bgMusicRef.current.muted = isMuted;
      if (screen === 'GAME' && !isPaused) {
        bgMusicRef.current.play().catch(() => {});
      } else {
        bgMusicRef.current.pause();
      }
    }
  }, [screen, isPaused, isMuted]);

  const playSound = (sound: React.RefObject<HTMLAudioElement | null>) => {
    if (!isMuted && sound.current) {
      sound.current.currentTime = 0;
      sound.current.play().catch(() => {});
    }
  };

  // --- Game Logic ---

  const spawnObject = useCallback((time: number) => {
    if (time - lastSpawnTimeRef.current > spawnIntervalRef.current) {
      const rand = Math.random();
      let type: GameObject['type'] = 'fruit';
      let subType = '';
      let points = 0;
      let size = 50;

      if (rand < 0.12) {
        type = 'bomb';
        size = 60;
      } else if (rand < 0.18) {
        type = 'coin';
        points = 20;
        size = 45;
      } else if (rand < 0.22) {
        type = 'stopwatch';
        size = 45;
      } else {
        const fruit = FRUITS[Math.floor(Math.random() * FRUITS.length)];
        type = 'fruit';
        subType = fruit.name;
        points = fruit.points;
        size = 55;
      }

      const newObj: GameObject = {
        id: nextIdRef.current++,
        x: Math.random() * (GAME_WIDTH - size),
        y: -size,
        type,
        subType,
        speed: (3 + Math.random() * 2) * speedMultiplierRef.current,
        points,
        size,
      };

      objectsRef.current.push(newObj);
      lastSpawnTimeRef.current = time;

      // Gradually increase difficulty
      spawnIntervalRef.current = Math.max(350, 1000 - (score / 100) * 40);
      speedMultiplierRef.current = 1 + (score / 400);
    }
  }, [score]);

  const updateGame = useCallback((time: number) => {
    if (isPaused) return;

    spawnObject(time);

    // Update positions in ref first for logic
    objectsRef.current = objectsRef.current.filter(obj => {
      obj.y += obj.speed;

      // Collision detection
      // The basket is visually at the bottom. 
      // Let's make the collision happen when the fruit is actually overlapping the basket.
      const basketY = GAME_HEIGHT - BASKET_HEIGHT - 20; 
      const hit = 
        obj.y + obj.size * 0.8 > basketY && // Bottom of fruit reaches basket top
        obj.y < basketY + BASKET_HEIGHT &&
        obj.x + obj.size * 0.8 > basketXRef.current &&
        obj.x + obj.size * 0.2 < basketXRef.current + BASKET_WIDTH;

      if (hit) {
        if (obj.type === 'fruit') {
          setScore(s => s + obj.points);
          playSound(catchSoundRef);
        } else if (obj.type === 'coin') {
          setScore(s => s + obj.points);
          playSound(coinSoundRef);
        } else if (obj.type === 'stopwatch') {
          setTimeLeft(t => t + 5);
          playSound(coinSoundRef);
        } else if (obj.type === 'bomb') {
          setLives(l => {
            const newLives = l - 1;
            if (newLives <= 0) endGame();
            return newLives;
          });
          playSound(bombSoundRef);
        }
        return false;
      }

      return obj.y < GAME_HEIGHT;
    });

    // Sync state for rendering
    setObjects([...objectsRef.current]);
    setBasketX(basketXRef.current);

    gameLoopRef.current = requestAnimationFrame(updateGame);
  }, [isPaused, spawnObject]);

  const startGame = () => {
    setScore(0);
    setLives(INITIAL_LIVES);
    setTimeLeft(INITIAL_TIMER);
    setIsPaused(false);
    objectsRef.current = [];
    setObjects([]);
    basketXRef.current = GAME_WIDTH / 2 - BASKET_WIDTH / 2;
    setBasketX(GAME_WIDTH / 2 - BASKET_WIDTH / 2);
    lastSpawnTimeRef.current = performance.now();
    spawnIntervalRef.current = 1000;
    speedMultiplierRef.current = 1;
    setScreen('GAME');
  };

  const endGame = () => {
    if (gameLoopRef.current) cancelAnimationFrame(gameLoopRef.current);
    setScreen('GAMEOVER');
    playSound(gameOverSoundRef);
    confetti({
      particleCount: 150,
      spread: 70,
      origin: { y: 0.6 },
      colors: ['#fbbf24', '#f87171', '#34d399']
    });
  };

  useEffect(() => {
    if (screen === 'GAME' && !isPaused) {
      gameLoopRef.current = requestAnimationFrame(updateGame);
      const timer = setInterval(() => {
        setTimeLeft(t => {
          if (t <= 1) {
            endGame();
            return 0;
          }
          return t - 1;
        });
      }, 1000);
      return () => {
        if (gameLoopRef.current) cancelAnimationFrame(gameLoopRef.current);
        clearInterval(timer);
      };
    }
  }, [screen, isPaused, updateGame]);

  // --- Input Handlers ---

  const handleMouseMove = (e: React.MouseEvent | React.TouchEvent) => {
    if (screen !== 'GAME' || isPaused) return;
    const container = e.currentTarget.getBoundingClientRect();
    const clientX = 'touches' in e ? e.touches[0].clientX : e.clientX;
    const relativeX = (clientX - container.left) * (GAME_WIDTH / container.width);
    basketXRef.current = Math.max(0, Math.min(GAME_WIDTH - BASKET_WIDTH, relativeX - BASKET_WIDTH / 2));
  };

  const handleKeyDown = (e: KeyboardEvent) => {
    if (screen !== 'GAME' || isPaused) return;
    const step = 40;
    if (e.key === 'ArrowLeft') {
      basketXRef.current = Math.max(0, basketXRef.current - step);
    } else if (e.key === 'ArrowRight') {
      basketXRef.current = Math.max(0, Math.min(GAME_WIDTH - BASKET_WIDTH, basketXRef.current + step));
    } else if (e.key === 'Escape' || e.key === 'p') {
      setIsPaused(p => !p);
    }
  };

  useEffect(() => {
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [screen, isPaused]);

  // --- Leaderboard Logic ---

  const saveScore = () => {
    if (!playerName.trim()) return;
    const newEntry: LeaderboardEntry = {
      name: playerName,
      score,
      date: new Date().toLocaleDateString(),
    };
    const updated = [...leaderboard, newEntry]
      .sort((a, b) => b.score - a.score)
      .slice(0, 5);
    setLeaderboard(updated);
    localStorage.setItem('fruit_catcher_leaderboard', JSON.stringify(updated));
    setScreen('LEADERBOARD');
    setPlayerName('');
  };

  const clearLeaderboard = () => {
    setLeaderboard([]);
    localStorage.removeItem('fruit_catcher_leaderboard');
  };

  // --- Render Helpers ---

  const renderHomeScreen = () => (
    <motion.div 
      initial={{ opacity: 0 }} 
      animate={{ opacity: 1 }} 
      exit={{ opacity: 0 }}
      className="flex flex-col items-center justify-center h-full space-y-12"
    >
      <div className="text-center space-y-6">
        <motion.div
          animate={{ rotate: [0, 5, -5, 0] }}
          transition={{ duration: 5, repeat: Infinity }}
          className="inline-block"
        >
          <h1 className="text-8xl font-black tracking-tighter text-transparent bg-clip-text bg-gradient-to-br from-yellow-400 via-orange-500 to-red-600 drop-shadow-[0_10px_10px_rgba(0,0,0,0.5)]">
            FRUIT CATCHER
          </h1>
        </motion.div>
        <p className="text-slate-400 font-bold tracking-[0.3em] uppercase text-sm animate-pulse">Master the Harvest</p>
      </div>

      <div className="flex flex-col w-72 space-y-5">
        <button 
          onClick={startGame}
          className="group relative flex items-center justify-center px-8 py-5 bg-emerald-500 hover:bg-emerald-400 text-white rounded-3xl font-black text-2xl transition-all hover:scale-105 active:scale-95 shadow-[0_10px_20px_rgba(16,185,129,0.3)]"
        >
          <Play className="mr-3 fill-current" size={28} />
          START GAME
        </button>
        
        <button 
          onClick={() => setScreen('LEADERBOARD')}
          className="flex items-center justify-center px-8 py-5 bg-slate-800 hover:bg-slate-700 text-white rounded-3xl font-black text-2xl transition-all hover:scale-105 active:scale-95 border-2 border-slate-700"
        >
          <Trophy className="mr-3 text-yellow-500" size={28} />
          LEADERBOARD
        </button>

        <div className="flex justify-between space-x-4">
          <button 
            onClick={() => setIsMuted(!isMuted)}
            className="p-5 bg-slate-800 hover:bg-slate-700 rounded-3xl transition-all border-2 border-slate-700 flex-1 flex justify-center"
          >
            {isMuted ? <VolumeX size={28} /> : <Volume2 size={28} />}
          </button>
          <button 
            className="p-5 bg-red-500/10 hover:bg-red-500/20 text-red-500 rounded-3xl transition-all border-2 border-red-500/20 flex-1 font-black text-xl"
            onClick={() => window.close()}
          >
            EXIT
          </button>
        </div>
      </div>
    </motion.div>
  );

  const renderGameScreen = () => (
    <div 
      className="relative w-full h-full cursor-none overflow-hidden"
      onMouseMove={handleMouseMove}
      onTouchMove={handleMouseMove}
    >
      {/* HUD */}
      <div className="absolute top-0 left-0 w-full p-8 flex justify-between items-start z-50">
        <div className="flex space-x-6">
          <div className="glass px-8 py-4 rounded-3xl flex items-center space-x-4">
            <Star className="text-yellow-400 fill-yellow-400" size={32} />
            <span className="text-4xl font-black font-mono tracking-tighter">{score.toString().padStart(4, '0')}</span>
          </div>
          <div className="glass px-8 py-4 rounded-3xl flex items-center space-x-3">
            {[...Array(INITIAL_LIVES)].map((_, i) => (
              <Heart 
                key={i} 
                size={32} 
                className={`${i < lives ? 'text-red-500 fill-red-500' : 'text-slate-700'} transition-all duration-500`} 
              />
            ))}
          </div>
        </div>

        <div className="flex flex-col items-center">
          <div className={`glass px-10 py-4 rounded-3xl flex items-center space-x-4 ${timeLeft < 10 ? 'bg-red-500/30 border-red-500/50 animate-pulse' : ''}`}>
            <Timer size={32} className={timeLeft < 10 ? 'text-red-500' : 'text-cyan-400'} />
            <span className="text-4xl font-black font-mono">{timeLeft}s</span>
          </div>
        </div>

        <div className="flex space-x-3">
          <button 
            onClick={() => setIsPaused(!isPaused)}
            className="glass p-4 rounded-2xl hover:bg-white/20 transition-all"
          >
            {isPaused ? <Play size={32} /> : <Pause size={32} />}
          </button>
          <button 
            onClick={() => setIsMuted(!isMuted)}
            className="glass p-4 rounded-2xl hover:bg-white/20 transition-all"
          >
            {isMuted ? <VolumeX size={32} /> : <Volume2 size={32} />}
          </button>
        </div>
      </div>

      {/* Game Area */}
      <div className="game-area w-full h-full relative">
        {/* Falling Objects */}
        {objects.map(obj => (
          <div 
            key={obj.id}
            className="falling-object flex items-center justify-center"
            style={{ 
              left: `${(obj.x / GAME_WIDTH) * 100}%`, 
              top: `${(obj.y / GAME_HEIGHT) * 100}%`,
              width: `${(obj.size / GAME_WIDTH) * 100}vw`,
              height: `${(obj.size / GAME_WIDTH) * 100}vw`,
              fontSize: `${(obj.size / GAME_WIDTH) * 80}vw`
            }}
          >
            {obj.type === 'fruit' && <span>{FRUITS.find(f => f.name === obj.subType)?.icon}</span>}
            {obj.type === 'bomb' && <span className="filter drop-shadow-[0_0_15px_rgba(255,0,0,0.6)]">💣</span>}
            {obj.type === 'coin' && <span className="filter drop-shadow-[0_0_15px_rgba(255,255,0,0.6)]">🪙</span>}
            {obj.type === 'stopwatch' && <span className="filter drop-shadow-[0_0_15px_rgba(0,255,255,0.6)]">⏱️</span>}
          </div>
        ))}

        {/* Basket */}
        <div 
          className="basket flex items-center justify-center"
          style={{ 
            left: `${(basketX / GAME_WIDTH) * 100}%`,
            top: `${((GAME_HEIGHT - BASKET_HEIGHT - 20) / GAME_HEIGHT) * 100}%`,
            width: `${(BASKET_WIDTH / GAME_WIDTH) * 100}vw`,
            height: `${(BASKET_HEIGHT / GAME_HEIGHT) * 100}vh`,
          }}
        >
          <div className="relative w-full h-full flex items-center justify-center">
             <span className="text-[10vw] filter drop-shadow-2xl">🧺</span>
          </div>
        </div>
      </div>

      {/* Pause Overlay */}
      <AnimatePresence>
        {isPaused && (
          <motion.div 
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="absolute inset-0 bg-slate-950/90 backdrop-blur-md z-[100] flex flex-col items-center justify-center"
          >
            <h2 className="text-8xl font-black mb-12 tracking-tighter text-glow">PAUSED</h2>
            <div className="flex space-x-6">
              <button 
                onClick={() => setIsPaused(false)}
                className="px-12 py-6 bg-emerald-500 hover:bg-emerald-400 rounded-3xl font-black text-2xl flex items-center shadow-xl shadow-emerald-500/20 transition-all hover:scale-105"
              >
                <Play className="mr-3 fill-current" /> RESUME
              </button>
              <button 
                onClick={() => setScreen('HOME')}
                className="px-12 py-6 bg-slate-800 hover:bg-slate-700 rounded-3xl font-black text-2xl flex items-center border-2 border-slate-700 transition-all hover:scale-105"
              >
                <Home className="mr-3" /> HOME
              </button>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );

  const renderLeaderboard = () => (
    <motion.div 
      initial={{ opacity: 0, scale: 0.95 }}
      animate={{ opacity: 1, scale: 1 }}
      className="flex flex-col items-center justify-center h-full max-w-2xl mx-auto p-8"
    >
      <div className="glass w-full rounded-[2.5rem] p-12 space-y-10">
        <div className="flex items-center justify-between">
          <h2 className="text-5xl font-black flex items-center tracking-tighter">
            <Trophy className="mr-4 text-yellow-500" size={48} />
            HALL OF FAME
          </h2>
          <button onClick={() => setScreen('HOME')} className="p-3 hover:bg-white/10 rounded-2xl transition-all">
            <X size={32} />
          </button>
        </div>

        <div className="space-y-4">
          {leaderboard.length > 0 ? (
            leaderboard.map((entry, i) => (
              <motion.div 
                initial={{ x: -20, opacity: 0 }}
                animate={{ x: 0, opacity: 1 }}
                transition={{ delay: i * 0.1 }}
                key={i}
                className={`flex items-center justify-between p-6 rounded-3xl border-2 ${i === 0 ? 'bg-yellow-500/10 border-yellow-500/30' : 'bg-white/5 border-white/5'}`}
              >
                <div className="flex items-center">
                  <span className={`w-12 h-12 flex items-center justify-center rounded-2xl font-black text-xl mr-6 ${i === 0 ? 'bg-yellow-500 text-slate-950' : 'bg-slate-800 text-slate-400'}`}>
                    {i + 1}
                  </span>
                  <div>
                    <p className="font-black text-2xl tracking-tight">{entry.name}</p>
                    <p className="text-sm text-slate-500 font-bold uppercase tracking-widest">{entry.date}</p>
                  </div>
                </div>
                <span className="text-4xl font-black text-emerald-400 font-mono">{entry.score}</span>
              </motion.div>
            ))
          ) : (
            <div className="text-center py-20 text-slate-600 font-bold text-xl italic">No legends recorded yet...</div>
          )}
        </div>

        <div className="flex space-x-5 pt-6">
          <button 
            onClick={() => setScreen('HOME')}
            className="flex-1 py-6 bg-slate-800 hover:bg-slate-700 rounded-3xl font-black text-xl transition-all border-2 border-slate-700"
          >
            BACK TO HOME
          </button>
          <button 
            onClick={clearLeaderboard}
            className="p-6 bg-red-500/10 hover:bg-red-500/20 text-red-500 rounded-3xl transition-all border-2 border-red-500/20"
            title="Clear Leaderboard"
          >
            <Trash2 size={32} />
          </button>
        </div>
      </div>
    </motion.div>
  );

  const renderGameOver = () => (
    <motion.div 
      initial={{ opacity: 0, y: 30 }}
      animate={{ opacity: 1, y: 0 }}
      className="flex flex-col items-center justify-center h-full max-w-xl mx-auto p-8"
    >
      <div className="glass w-full rounded-[3rem] p-14 text-center space-y-10">
        <div className="space-y-4">
          <h2 className="text-7xl font-black text-red-500 tracking-tighter text-glow">GAME OVER</h2>
          <p className="text-slate-400 font-bold tracking-widest uppercase">The harvest has ended.</p>
        </div>

        <div className="py-12 bg-white/5 rounded-[2rem] border-2 border-white/5">
          <p className="text-sm uppercase tracking-[0.4em] text-slate-500 font-black mb-4">Final Score</p>
          <p className="text-9xl font-black text-emerald-400 font-mono tracking-tighter">{score}</p>
        </div>

        <div className="space-y-5">
          <input 
            type="text" 
            placeholder="ENTER YOUR NAME"
            value={playerName}
            onChange={(e) => setPlayerName(e.target.value.toUpperCase())}
            maxLength={12}
            className="w-full px-8 py-6 bg-slate-900 border-2 border-slate-800 rounded-3xl text-center font-black text-3xl focus:outline-none focus:ring-4 focus:ring-emerald-500/50 transition-all placeholder:text-slate-800"
          />
          <button 
            onClick={saveScore}
            disabled={!playerName.trim()}
            className="w-full py-6 bg-emerald-500 hover:bg-emerald-400 disabled:opacity-30 disabled:cursor-not-allowed rounded-3xl font-black text-2xl shadow-2xl shadow-emerald-500/30 transition-all hover:scale-[1.02] active:scale-95"
          >
            SAVE TO LEADERBOARD
          </button>
        </div>

        <div className="grid grid-cols-2 gap-5 pt-4">
          <button 
            onClick={startGame}
            className="py-6 bg-slate-800 hover:bg-slate-700 rounded-3xl font-black text-xl flex items-center justify-center transition-all border-2 border-slate-700"
          >
            <RotateCcw className="mr-3" size={24} /> RESTART
          </button>
          <button 
            onClick={() => setScreen('HOME')}
            className="py-6 bg-slate-800 hover:bg-slate-700 rounded-3xl font-black text-xl flex items-center justify-center transition-all border-2 border-slate-700"
          >
            <Home className="mr-3" size={24} /> HOME
          </button>
        </div>
      </div>
    </motion.div>
  );

  return (
    <div className="game-container">
      {/* 1. Sky Gradient Layer */}
      <div className="bg-animated" />
      <div className="sun-glow" />
      
      {/* 2. Particle/Sparkle Layer */}
      <div className="absolute inset-0 pointer-events-none z-[1]">
        {/* Light Particles */}
        {[...Array(30)].map((_, i) => (
          <div 
            key={`particle-${i}`}
            className="absolute bg-white/40 rounded-full blur-[1px]"
            style={{
              width: Math.random() * 6 + 2 + 'px',
              height: Math.random() * 6 + 2 + 'px',
              top: Math.random() * 100 + '%',
              left: Math.random() * 100 + '%',
              animation: `pulse ${4 + Math.random() * 6}s infinite`,
              animationDelay: `${Math.random() * 5}s`
            }}
          />
        ))}
        
        {/* Sparkles */}
        {[...Array(15)].map((_, i) => (
          <div 
            key={`sparkle-${i}`}
            className="sparkle"
            style={{
              top: Math.random() * 100 + '%',
              left: Math.random() * 100 + '%',
              animationDelay: `${Math.random() * 3}s`
            }}
          />
        ))}
      </div>

      {/* 3. Moving Clouds Layer */}
      <div className="absolute inset-0 pointer-events-none z-[2]">
        <div className="cloud w-40 h-20 top-10" style={{ animation: 'cloudMove 40s linear infinite', left: '-300px' }} />
        <div className="cloud w-60 h-28 top-1/4" style={{ animation: 'cloudMove 60s linear infinite', animationDelay: '-15s', left: '-400px' }} />
        <div className="cloud w-52 h-24 top-1/2" style={{ animation: 'cloudMove 50s linear infinite', animationDelay: '-30s', left: '-350px' }} />
        <div className="cloud w-72 h-32 bottom-20" style={{ animation: 'cloudMove 70s linear infinite', animationDelay: '-10s', left: '-500px' }} />
      </div>

      {/* Soft Overglow */}
      <div className="absolute inset-0 bg-[radial-gradient(circle_at_50%_20%,rgba(255,255,255,0.3),transparent_80%)] pointer-events-none z-[3]" />

      <AnimatePresence mode="wait">
        {screen === 'HOME' && renderHomeScreen()}
        {screen === 'GAME' && renderGameScreen()}
        {screen === 'LEADERBOARD' && renderLeaderboard()}
        {screen === 'GAMEOVER' && renderGameOver()}
      </AnimatePresence>

      {/* Version & Credits */}
      <div className="absolute bottom-6 left-0 w-full text-center text-slate-800 text-[10px] font-black tracking-[0.5em] uppercase pointer-events-none">
        Fruit Catcher Pro • Premium Arcade Experience
      </div>
    </div>
  );
}
