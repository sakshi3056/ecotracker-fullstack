import { useState, useEffect, useCallback, useMemo } from "react";
import {
  AreaChart, Area, BarChart, Bar, PieChart, Pie, Cell,
  XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer, ReferenceLine,
} from "recharts";

// ─── APP LIST ────────────────────────────────────────────────────────────────
const APP_LIST = [
  { id:"whatsapp",   name:"WhatsApp",     icon:"💬", category:"Social",    color:"#25D366", factor:0.006 },
  { id:"instagram",  name:"Instagram",    icon:"📸", category:"Social",    color:"#E1306C", factor:0.012 },
  { id:"facebook",   name:"Facebook",     icon:"👥", category:"Social",    color:"#1877F2", factor:0.009 },
  { id:"twitter",    name:"X / Twitter",  icon:"🐦", category:"Social",    color:"#14171A", factor:0.007 },
  { id:"snapchat",   name:"Snapchat",     icon:"👻", category:"Social",    color:"#FFFC00", factor:0.010 },
  { id:"youtube",    name:"YouTube",      icon:"▶️", category:"Streaming", color:"#FF0000", factor:0.036 },
  { id:"netflix",    name:"Netflix",      icon:"🎬", category:"Streaming", color:"#E50914", factor:0.042 },
  { id:"tiktok",     name:"TikTok",       icon:"🎵", category:"Streaming", color:"#010101", factor:0.030 },
  { id:"hotstar",    name:"Hotstar",      icon:"⭐", category:"Streaming", color:"#1B74E4", factor:0.038 },
  { id:"primevideo", name:"Prime Video",  icon:"🎥", category:"Streaming", color:"#00A8E1", factor:0.040 },
  { id:"zoom",       name:"Zoom",         icon:"📹", category:"Work",      color:"#2D8CFF", factor:0.050 },
  { id:"teams",      name:"MS Teams",     icon:"💼", category:"Work",      color:"#6264A7", factor:0.048 },
  { id:"meet",       name:"Google Meet",  icon:"🤝", category:"Work",      color:"#00897B", factor:0.047 },
  { id:"gmail",      name:"Gmail",        icon:"📧", category:"Email",     color:"#EA4335", factor:0.004 },
  { id:"chrome",     name:"Chrome",       icon:"🌐", category:"Browsing",  color:"#4285F4", factor:0.012 },
  { id:"spotify",    name:"Spotify",      icon:"🎧", category:"Audio",     color:"#1DB954", factor:0.002 },
  { id:"discord",    name:"Discord",      icon:"🎮", category:"Gaming",    color:"#5865F2", factor:0.018 },
  { id:"pubg",       name:"PUBG Mobile",  icon:"🔫", category:"Gaming",    color:"#F5A623", factor:0.022 },
  { id:"freefire",   name:"Free Fire",    icon:"🔥", category:"Gaming",    color:"#FF6B35", factor:0.020 },
  { id:"maps",       name:"Google Maps",  icon:"🗺️", category:"Utility",  color:"#34A853", factor:0.008 },
];

const CATEGORIES = ["All","Social","Streaming","Work","Email","Browsing","Audio","Gaming","Utility"];
const MONTHS = ["Jan","Feb","Mar","Apr","May","Jun","Jul","Aug","Sep","Oct","Nov","Dec"];
const CAT_COLORS = { Social:"#22c55e",Streaming:"#06b6d4",Work:"#6366f1",Email:"#f97316",Browsing:"#3b82f6",Audio:"#a855f7",Gaming:"#ec4899",Utility:"#14b8a6" };
const DEFAULT_GOAL = 80;

// ─── HELPERS ─────────────────────────────────────────────────────────────────
const fmtDate = (d = new Date()) => d.toLocaleDateString("en-IN", { day:"2-digit", month:"short", year:"numeric" });
const fmtTime = (d = new Date()) => d.toLocaleTimeString("en-IN", { hour:"2-digit", minute:"2-digit" });
const fmtShort = (d) => d.toLocaleDateString("en-IN", { day:"2-digit", month:"short" });

function getWeekKey(date) {
  const d = new Date(Date.UTC(date.getFullYear(), date.getMonth(), date.getDate()));
  d.setUTCDate(d.getUTCDate() + 4 - (d.getUTCDay() || 7));
  const y = d.getUTCFullYear();
  const wk = Math.ceil((((d - new Date(Date.UTC(y, 0, 1))) / 86400000) + 1) / 7);
  return `W${wk} '${String(y).slice(2)}`;
}
const getMonthKey = (d) => d.toLocaleDateString("en-IN", { month:"short", year:"numeric" });

function groupByDate(entries) {
  const m = {};
  entries.forEach(e => { m[e.date] = (m[e.date] || 0) + e.totalCO2g; });
  return m;
}

function getGrade(g) {
  if (g < 30)  return { g:"A+", c:"#16a34a", t:"Outstanding!" };
  if (g < 60)  return { g:"A",  c:"#16a34a", t:"Excellent!" };
  if (g < 100) return { g:"B",  c:"#22c55e", t:"Good — keep it up!" };
  if (g < 160) return { g:"C",  c:"#d97706", t:"Moderate usage." };
  if (g < 250) return { g:"D",  c:"#ea580c", t:"High usage." };
  return              { g:"F",  c:"#dc2626", t:"Very high!" };
}

// ─── API LAYER ────────────────────────────────────────────────────────────────
// ⚠️  Change this to your PHP server URL. No trailing slash.
const API_BASE = "/api"; // Vite proxies /api → http://localhost:3001/api in dev // Node.js backend on port 3001

// Stores the auth token in memory + localStorage
const TokenStore = {
  get:   ()  => localStorage.getItem("eco_token") || "",
  set:   t   => localStorage.setItem("eco_token", t),
  clear: ()  => localStorage.removeItem("eco_token"),
};

// Core fetch wrapper — automatically sends Authorization: Bearer header
async function api(method, path, body = null) {
  const headers = { "Content-Type": "application/json" };
  const token = TokenStore.get();
  if (token) headers["Authorization"] = `Bearer ${token}`;
  const opts = { method, headers };
  if (body) opts.body = JSON.stringify(body);
  const res = await fetch(`${API_BASE}${path}`, opts);
  const json = await res.json();
  if (!res.ok) throw new Error(json.error || `HTTP ${res.status}`);
  return json;
}

// ─── NOTIFICATIONS ───────────────────────────────────────────────────────────
function requestNotifPermission(cb) {
  if (!("Notification" in window)) { cb && cb(false); return; }
  if (Notification.permission === "granted") { cb && cb(true); return; }
  if (Notification.permission !== "denied") {
    Notification.requestPermission().then(p => cb && cb(p === "granted"));
  } else { cb && cb(false); }
}

function sendNotif(title, body) {
  if ("Notification" in window && Notification.permission === "granted") {
    try { new Notification(title, { body }); } catch(e) {}
  }
}

async function checkNotifs(entries, goal, prefs) {
  if (!prefs.notif || !("Notification" in window) || Notification.permission !== "granted") return;
  const today = fmtDate(new Date());
  const now   = new Date();
  const todayCO2 = entries.filter(e => e.date === today).reduce((s, e) => s + e.totalCO2g, 0);
  const pct = (todayCO2 / goal.daily) * 100;

  // Load notification log from server
  let nlog = {};
  try { const r = await api("GET", "/nlog"); nlog = r.flags || {}; } catch(e) { return; }

  // Daily reminder at 8pm if not logged today
  if (now.getHours() >= 20 && !nlog[`d_${today}`] && !entries.find(e => e.date === today)) {
    sendNotif("⏰ Don't forget to log today!", "You haven't tracked your digital carbon footprint yet today.");
    api("POST", "/nlog", { flag: `d_${today}` }).catch(() => {});
  }
  // 80% goal alert
  if (pct >= 80 && pct < 100 && !nlog[`g80_${today}`]) {
    sendNotif("⚠️ 80% of Daily Goal Reached", `You've used ${todayCO2.toFixed(1)}g CO₂ today. Your limit is ${goal.daily}g.`);
    api("POST", "/nlog", { flag: `g80_${today}` }).catch(() => {});
  }
  // Weekly recap every Sunday
  if (now.getDay() === 0) {
    const wk = getWeekKey(now);
    if (!nlog[`wk_${wk}`]) {
      const wkEntries = entries.filter(e => (Date.now() - new Date(e.rawDate || e.date).getTime()) < 7 * 86400000);
      const wkTotal = wkEntries.reduce((s, e) => s + e.totalCO2g, 0);
      sendNotif("📊 Your Weekly CO₂ Summary", `This week: ${wkTotal.toFixed(1)}g CO₂ across ${wkEntries.length} sessions. Open EcoTracker to see your report!`);
      api("POST", "/nlog", { flag: `wk_${wk}` }).catch(() => {});
    }
  }
}

// ─── TIP ENGINE ──────────────────────────────────────────────────────────────
function generateTips(entries) {
  const appIds = entries.flatMap(e => e.apps.map(a => a.id));
  const tips = [];
  if (["youtube","netflix","hotstar","primevideo","tiktok"].some(x => appIds.includes(x)))
    tips.push({ icon:"📺", impact:"High", title:"Lower your streaming quality", desc:"Switch from 4K/HD to 720p. Cuts streaming CO₂ by up to 86% per session.", saving:"~30g CO₂/hr" });
  if (["zoom","meet","teams"].some(x => appIds.includes(x)))
    tips.push({ icon:"📹", impact:"High", title:"Turn off camera during calls", desc:"Camera-on calls use 12× more data. Audio-only saves ~25g CO₂/hr.", saving:"~25g CO₂/hr" });
  if (["instagram","tiktok","snapchat"].some(x => appIds.includes(x)))
    tips.push({ icon:"📸", impact:"Medium", title:"Disable autoplay on social apps", desc:"TikTok/Reels/Snapchat autoplay continuously. Disabling saves ~30% data.", saving:"~8g CO₂/hr" });
  if (["discord","pubg","freefire"].some(x => appIds.includes(x)))
    tips.push({ icon:"🎮", impact:"High", title:"Shorten online gaming sessions", desc:"Real-time servers emit constantly. Offline modes = zero server CO₂.", saving:"~20g/session" });
  if (appIds.includes("gmail"))
    tips.push({ icon:"📧", impact:"Low", title:"Unsubscribe from newsletters", desc:"Every stored email emits ~4g CO₂/year. Mass-unsubscribing saves energy.", saving:"~4g/email/yr" });
  if (appIds.includes("spotify"))
    tips.push({ icon:"🎧", impact:"Low", title:"Download music offline", desc:"Download playlists on Wi-Fi, listen offline — eliminates server load.", saving:"~2g CO₂/hr" });
  tips.push(
    { icon:"🌙", impact:"Medium", title:"Enable dark mode everywhere", desc:"OLED screens use 60% less power on dark backgrounds.", saving:"~10g CO₂/hr" },
    { icon:"📶", impact:"Low", title:"Use Wi-Fi over mobile data", desc:"Wi-Fi is 3× more energy-efficient per GB than 4G/5G.", saving:"~5g CO₂/GB" },
    { icon:"☁️", impact:"Medium", title:"Clean your cloud storage", desc:"Delete Drive/iCloud files to reduce always-on server load.", saving:"~1g/GB/month" },
    { icon:"🔋", impact:"Medium", title:"Use battery saver mode", desc:"Lower screen brightness + CPU = less electricity = less CO₂.", saving:"~8g CO₂/hr" },
  );
  return tips.slice(0, 10);
}

// ─── SMART SUGGESTIONS ───────────────────────────────────────────────────────
function generateSuggestions(entries) {
  if (entries.length < 2) return [{ icon:"🌱", text:"Log at least 2 sessions and we'll start detecting your usage patterns for personalized suggestions!" }];
  const tips = [];
  const appDays = {};
  const appStats = {};
  entries.forEach(e => {
    const dayName = ["Sun","Mon","Tue","Wed","Thu","Fri","Sat"][new Date(e.rawDate || e.date).getDay()];
    e.apps.forEach(a => {
      if (!appDays[a.id]) appDays[a.id] = {};
      appDays[a.id][dayName] = (appDays[a.id][dayName] || 0) + 1;
      if (!appStats[a.id]) appStats[a.id] = { name:a.name, icon:a.icon, hrs:0, co2:0, n:0 };
      appStats[a.id].hrs += a.hours;
      appStats[a.id].co2 += a.co2g;
      appStats[a.id].n   += 1;
    });
  });
  // Pattern: same app on same day repeatedly
  Object.entries(appDays).forEach(([id, days]) => {
    const top = Object.entries(days).sort((a,b) => b[1]-a[1])[0];
    if (top && top[1] >= 2) {
      const app = APP_LIST.find(a => a.id === id);
      if (app && ["youtube","netflix","tiktok","hotstar","primevideo"].includes(id))
        tips.push({ icon:"📅", text:`You always use ${app.icon} ${app.name} on ${top[0]}s. Try downloading content on Wi-Fi beforehand to watch offline — saves up to 36g CO₂/hr.` });
      if (app && ["pubg","freefire"].includes(id))
        tips.push({ icon:"🎮", text:`You frequently play ${app.icon} ${app.name} on ${top[0]}s. Mixing in offline modes reduces your server-side emissions by ~20g per session.` });
    }
  });
  // High average session hours
  Object.entries(appStats).forEach(([id, d]) => {
    const avg = d.hrs / d.n;
    if (avg > 2 && ["youtube","netflix","tiktok"].includes(id))
      tips.push({ icon:"⏱️", text:`Your average ${d.icon} ${d.name} session is ${avg.toFixed(1)} hrs. Setting a 1.5 hr timer could cut your streaming CO₂ by ${Math.round((avg - 1.5) / avg * 100)}%.` });
    if (["zoom","meet","teams"].includes(id) && d.hrs > 2)
      tips.push({ icon:"📹", text:`You've logged ${d.hrs.toFixed(1)} hrs of ${d.icon} ${d.name}. Turning off your camera when not presenting saves ~25g CO₂/hr.` });
  });
  // Top CO₂ app
  const top = Object.values(appStats).sort((a,b) => b.co2 - a.co2)[0];
  if (top) {
    const app = APP_LIST.find(a => a.name === top.name);
    tips.push({ icon:"🎯", text:`${top.icon} ${top.name} is your biggest CO₂ source (${top.co2.toFixed(0)}g total). Cutting just 30 min/day could save ~${((app?.factor||0.02)*0.5*1000).toFixed(0)}g CO₂ daily.` });
  }
  return tips.slice(0, 6);
}

// ─── DYNAMIC CSS ─────────────────────────────────────────────────────────────
function buildCSS(dark) {
  const t = dark ? {
    bg:"#0d1f14", card:"#162a1e", bdr:"#1e3828", bdr2:"#2a4a36",
    gbg:"#0f2d1a", gmid:"#1a3d24", txt:"#d4f0df", mu:"#7aac8c", li:"#3d6b50",
    sh:"0 1px 3px rgba(0,0,0,.4)", shm:"0 4px 14px rgba(0,0,0,.5)"
  } : {
    bg:"#f4faf6", card:"#ffffff", bdr:"#ddeee4", bdr2:"#c8e3d0",
    gbg:"#dcfce7", gmid:"#bbf7d0", txt:"#111827", mu:"#6b7280", li:"#9ca3af",
    sh:"0 1px 4px rgba(0,0,0,.07)", shm:"0 4px 12px rgba(0,0,0,.09)"
  };
  return `
@import url('https://fonts.googleapis.com/css2?family=Nunito:wght@400;600;700;800;900&family=JetBrains+Mono:wght@400;600&display=swap');
*,*::before,*::after{box-sizing:border-box;margin:0;padding:0;}
:root{
  --bg:${t.bg};--card:${t.card};--bdr:${t.bdr};--bdr2:${t.bdr2};
  --green:#16a34a;--green2:#22c55e;--gbg:${t.gbg};--gmid:${t.gmid};
  --txt:${t.txt};--mu:${t.mu};--li:${t.li};
  --red:#dc2626;--amber:#d97706;--sh:${t.sh};--shm:${t.shm};--r:14px;
}
body{font-family:'Nunito',sans-serif;background:var(--bg);color:var(--txt);font-size:14px;min-height:100vh;transition:background .25s,color .25s;}
button,input,select,textarea{font-family:'Nunito',sans-serif;}
button{cursor:pointer;}

/* AUTH */
.auth{min-height:100vh;display:flex;}
.auth-panel{width:420px;flex-shrink:0;background:linear-gradient(160deg,#14532d 0%,#166534 40%,#15803d 70%,#16a34a 100%);display:flex;flex-direction:column;justify-content:center;padding:60px 48px;position:relative;overflow:hidden;}
.auth-panel::before{content:'';position:absolute;width:500px;height:500px;border-radius:50%;border:1px solid rgba(255,255,255,.07);top:-200px;right:-200px;}
.auth-panel::after{content:'';position:absolute;width:300px;height:300px;border-radius:50%;border:1px solid rgba(255,255,255,.07);bottom:-100px;left:-100px;}
.ap-logo{display:flex;align-items:center;gap:14px;margin-bottom:52px;z-index:1;position:relative;}
.ap-icon{width:52px;height:52px;background:rgba(255,255,255,.15);border-radius:14px;display:flex;align-items:center;justify-content:center;font-size:24px;border:1px solid rgba(255,255,255,.25);}
.ap-name{font-size:22px;font-weight:900;color:#fff;}.ap-sub{font-size:12px;color:rgba(255,255,255,.6);}
.ap-headline{font-size:32px;font-weight:900;color:#fff;line-height:1.25;margin-bottom:18px;z-index:1;position:relative;}
.ap-headline em{color:#86efac;font-style:normal;}
.ap-body{font-size:14px;color:rgba(255,255,255,.75);line-height:1.7;z-index:1;position:relative;margin-bottom:48px;}
.ap-facts{display:flex;flex-direction:column;gap:12px;z-index:1;position:relative;}
.ap-fact{display:flex;align-items:center;gap:12px;background:rgba(255,255,255,.08);border-radius:10px;padding:12px 16px;border:1px solid rgba(255,255,255,.12);}
.apf-icon{font-size:18px;}.apf-text{font-size:13px;color:rgba(255,255,255,.85);line-height:1.4;}.apf-text strong{color:#fff;}
.auth-form-side{flex:1;display:flex;align-items:center;justify-content:center;padding:40px;background:var(--card);}
.auth-box{width:100%;max-width:380px;}
.auth-box-title{font-size:26px;font-weight:900;margin-bottom:6px;}
.auth-box-sub{color:var(--mu);font-size:13px;margin-bottom:32px;}
.auth-tabs{display:flex;background:var(--bg);border-radius:10px;padding:4px;gap:4px;margin-bottom:28px;}
.auth-tab{flex:1;padding:9px;text-align:center;border-radius:7px;border:none;background:none;font-size:13px;font-weight:700;color:var(--mu);transition:all .2s;}
.auth-tab.on{background:var(--card);color:var(--green);box-shadow:var(--sh);}
.af{display:flex;flex-direction:column;gap:6px;margin-bottom:16px;}
.af label{font-size:12px;font-weight:700;color:var(--txt);}
.af input{border:1.5px solid var(--bdr2);border-radius:10px;padding:11px 14px;font-size:14px;color:var(--txt);outline:none;transition:border-color .2s;background:var(--bg);}
.af input:focus{border-color:var(--green2);}.af input::placeholder{color:var(--li);}
.auth-err{background:#fee2e2;color:var(--red);border-radius:8px;padding:10px 14px;font-size:13px;font-weight:600;margin-bottom:12px;}
.auth-cta{width:100%;background:var(--green);color:#fff;border:none;border-radius:10px;padding:13px;font-weight:800;font-size:15px;margin:8px 0 16px;transition:background .2s;}
.auth-cta:hover{background:#15803d;}.auth-cta:disabled{background:var(--li);cursor:not-allowed;}
.auth-hint{text-align:center;font-size:12px;color:var(--mu);}
.auth-link{color:var(--green);font-weight:700;cursor:pointer;}

/* SHELL */
.shell{display:flex;min-height:100vh;}

/* SIDEBAR */
.sidebar{width:248px;min-height:100vh;background:var(--card);border-right:1px solid var(--bdr);display:flex;flex-direction:column;position:fixed;top:0;left:0;z-index:50;transition:background .25s;}
.sb-brand{padding:20px;border-bottom:1px solid var(--bdr);display:flex;align-items:center;gap:12px;}
.sb-icon{width:38px;height:38px;background:var(--green);border-radius:10px;display:flex;align-items:center;justify-content:center;font-size:18px;}
.sb-name{font-size:15px;font-weight:900;}.sb-sub{font-size:11px;color:var(--mu);}
.sb-nav{padding:14px 10px;flex:1;overflow-y:auto;}
.sb-section{font-size:10px;font-weight:800;color:var(--li);text-transform:uppercase;letter-spacing:.8px;padding:10px 10px 4px;}
.sb-item{display:flex;align-items:center;gap:10px;padding:10px 12px;border-radius:9px;border:none;background:none;width:100%;text-align:left;font-size:14px;font-weight:600;color:var(--mu);margin-bottom:3px;transition:all .15s;}
.sb-item:hover{background:var(--gbg);color:var(--txt);}.sb-item.on{background:var(--green);color:#fff;}
.sb-icon2{font-size:16px;width:22px;text-align:center;flex-shrink:0;}
.sb-foot{padding:14px 16px;border-top:1px solid var(--bdr);}
.sb-user{display:flex;align-items:center;gap:10px;}
.sb-avatar{width:34px;height:34px;background:var(--green);border-radius:50%;display:flex;align-items:center;justify-content:center;font-size:13px;font-weight:800;color:#fff;flex-shrink:0;}
.sb-uname{font-size:13px;font-weight:700;}.sb-uemail{font-size:10px;color:var(--mu);overflow:hidden;text-overflow:ellipsis;white-space:nowrap;max-width:110px;}
.sb-actions{display:flex;gap:4px;margin-left:auto;}
.sb-btn{border:none;background:none;font-size:15px;color:var(--mu);padding:4px 6px;border-radius:6px;}
.sb-btn:hover{background:var(--gbg);color:var(--txt);}

/* CONTENT */
.content{margin-left:248px;flex:1;padding:30px 32px;}
.ph{margin-bottom:24px;}.ph-title{font-size:26px;font-weight:900;}.ph-sub{font-size:13px;color:var(--mu);margin-top:4px;}

/* CARD */
.card{background:var(--card);border:1px solid var(--bdr);border-radius:var(--r);box-shadow:var(--sh);}
.card-inner{padding:22px;}.ct{font-size:15px;font-weight:800;margin-bottom:3px;}.cs{font-size:12px;color:var(--mu);margin-bottom:16px;}

/* LOG PAGE */
.log-layout{display:grid;grid-template-columns:1fr 380px;gap:16px;}
.cat-row{display:flex;flex-wrap:wrap;gap:8px;margin-bottom:16px;}
.cat-pill{padding:5px 14px;border-radius:20px;border:1.5px solid var(--bdr2);background:var(--card);font-size:12px;font-weight:700;color:var(--mu);transition:all .15s;}
.cat-pill:hover{border-color:var(--green2);color:var(--green);}.cat-pill.on{background:var(--green);color:#fff;border-color:var(--green);}
.search-row{display:flex;align-items:center;gap:10px;background:var(--bg);border:1.5px solid var(--bdr2);border-radius:10px;padding:9px 14px;margin-bottom:14px;}
.search-row input{border:none;background:none;outline:none;font-size:14px;color:var(--txt);flex:1;}.search-row input::placeholder{color:var(--li);}
.app-grid{display:grid;grid-template-columns:repeat(2,1fr);gap:10px;max-height:420px;overflow-y:auto;padding-right:4px;}
.app-grid::-webkit-scrollbar{width:4px;}.app-grid::-webkit-scrollbar-thumb{background:var(--bdr2);border-radius:4px;}
.app-tile{display:flex;align-items:center;gap:11px;padding:11px 12px;border-radius:10px;border:1.5px solid var(--bdr);background:var(--card);cursor:pointer;transition:all .15s;user-select:none;}
.app-tile:hover{border-color:var(--green2);background:var(--gbg);}.app-tile.sel{border-color:var(--green);background:var(--gbg);}
.at-icon{width:36px;height:36px;border-radius:8px;display:flex;align-items:center;justify-content:center;font-size:18px;flex-shrink:0;}
.at-name{font-size:13px;font-weight:700;line-height:1.2;}.at-cat{font-size:11px;color:var(--mu);}
.at-factor{font-size:10px;color:var(--green);font-weight:700;font-family:'JetBrains Mono',monospace;margin-top:2px;}
.at-check{margin-left:auto;width:20px;height:20px;border-radius:50%;border:2px solid var(--bdr2);display:flex;align-items:center;justify-content:center;font-size:11px;flex-shrink:0;}
.app-tile.sel .at-check{background:var(--green);border-color:var(--green);color:#fff;}
.panel-scroll{max-height:300px;overflow-y:auto;padding-right:4px;}
.panel-scroll::-webkit-scrollbar{width:4px;}.panel-scroll::-webkit-scrollbar-thumb{background:var(--bdr2);border-radius:4px;}
.sel-app-row{display:flex;align-items:center;gap:10px;padding:10px 12px;background:var(--bg);border-radius:10px;margin-bottom:8px;border:1px solid var(--bdr);}
.sar-icon{font-size:16px;width:24px;text-align:center;}.sar-name{flex:1;font-size:13px;font-weight:700;}
.sar-input-wrap{display:flex;align-items:center;gap:5px;}
.sar-input{width:58px;text-align:center;border:1.5px solid var(--bdr2);border-radius:7px;padding:5px 6px;font-size:13px;font-weight:700;color:var(--txt);outline:none;background:var(--card);}
.sar-input:focus{border-color:var(--green2);}.sar-unit{font-size:11px;color:var(--mu);}
.sar-co2{font-size:11px;font-weight:700;color:var(--green);font-family:'JetBrains Mono',monospace;text-align:right;min-width:48px;}
.sar-remove{background:none;border:none;color:var(--li);font-size:16px;padding:2px 4px;}.sar-remove:hover{color:var(--red);}
.co2-box{background:var(--gbg);border:1.5px solid var(--gmid);border-radius:12px;padding:16px;margin:14px 0;display:flex;justify-content:space-between;align-items:center;}
.co2-lbl{font-size:12px;color:var(--mu);margin-bottom:3px;}.co2-val{font-size:30px;font-weight:900;color:var(--green);line-height:1;}
.co2-unit{font-size:13px;color:var(--mu);font-weight:600;}.co2-eq{font-size:11px;color:var(--mu);margin-top:4px;}.co2-icon{font-size:40px;}
.log-btn{width:100%;background:var(--green);color:#fff;border:none;border-radius:10px;padding:13px;font-weight:800;font-size:15px;transition:background .2s;}
.log-btn:hover:not(:disabled){background:#15803d;}.log-btn:disabled{background:var(--li);cursor:not-allowed;}
.empty-state{text-align:center;padding:40px 20px;color:var(--mu);}
.empty-state .es-icon{font-size:40px;margin-bottom:12px;}

/* STATS */
.stat-row{display:grid;grid-template-columns:repeat(4,1fr);gap:14px;margin-bottom:18px;}
.stat-card{background:var(--card);border:1px solid var(--bdr);border-radius:var(--r);padding:18px;box-shadow:var(--sh);}
.sc-icon-wrap{width:40px;height:40px;border-radius:10px;display:flex;align-items:center;justify-content:center;font-size:18px;margin-bottom:10px;}
.sc-val{font-size:24px;font-weight:900;margin-bottom:2px;}.sc-lbl{font-size:12px;color:var(--mu);}

/* DASHBOARD */
.dash-empty{display:flex;flex-direction:column;align-items:center;justify-content:center;min-height:400px;text-align:center;color:var(--mu);}
.dash-empty-icon{font-size:64px;margin-bottom:16px;opacity:.5;}.dash-empty h3{font-size:18px;font-weight:800;color:var(--txt);margin-bottom:8px;}.dash-empty p{font-size:13px;line-height:1.6;max-width:320px;}
.dash-grid{display:grid;grid-template-columns:3fr 2fr;gap:14px;margin-bottom:18px;}
.dash-bot{display:grid;grid-template-columns:1fr 1fr;gap:14px;}

/* GOALS */
.goals-grid{display:grid;grid-template-columns:1fr 1fr;gap:16px;margin-bottom:18px;}
.goal-inp{width:100%;border:2px solid var(--bdr2);border-radius:10px;padding:12px 16px;font-size:24px;font-weight:900;color:var(--txt);background:var(--bg);outline:none;text-align:center;transition:border-color .2s;}
.goal-inp:focus{border-color:var(--green2);}
.preset-row{display:flex;gap:8px;flex-wrap:wrap;margin:10px 0 14px;}
.preset-btn{padding:5px 14px;border-radius:20px;border:1.5px solid var(--bdr2);background:var(--card);font-size:12px;font-weight:700;color:var(--mu);transition:all .15s;}
.preset-btn:hover{border-color:var(--green2);color:var(--green);}.preset-btn.on{background:var(--green);color:#fff;border-color:var(--green);}
.save-goal-btn{width:100%;background:var(--green);color:#fff;border:none;border-radius:10px;padding:12px;font-weight:800;font-size:14px;transition:background .2s;}
.save-goal-btn:hover{background:#15803d;}
.prog-bar-bg{height:14px;background:var(--bg);border-radius:10px;overflow:hidden;border:1px solid var(--bdr);margin:10px 0 8px;}
.prog-bar-fill{height:100%;border-radius:10px;transition:width .6s ease;}
.streak-row{display:flex;align-items:center;gap:12px;padding:10px 0;border-bottom:1px solid var(--bdr);}
.streak-row:last-child{border-bottom:none;}
.streak-ico{font-size:22px;width:30px;text-align:center;}.streak-name{flex:1;font-size:13px;font-weight:600;}
.streak-val{font-size:20px;font-weight:900;}.streak-lbl{font-size:10px;color:var(--mu);}

/* REPORTS */
.rep-tabs{display:flex;background:var(--bg);border-radius:10px;padding:4px;gap:4px;margin-bottom:20px;width:fit-content;}
.rep-tab{padding:8px 22px;border-radius:7px;border:none;background:none;font-size:13px;font-weight:700;color:var(--mu);transition:all .2s;}
.rep-tab.on{background:var(--card);color:var(--green);box-shadow:var(--sh);}
.rep-stats{display:grid;grid-template-columns:repeat(4,1fr);gap:14px;margin-bottom:18px;}
.rep-grid{display:grid;grid-template-columns:3fr 2fr;gap:14px;margin-bottom:18px;}
.bw-grid{display:grid;grid-template-columns:1fr 1fr;gap:14px;margin-bottom:18px;}
.bw-label{font-size:11px;font-weight:800;text-transform:uppercase;letter-spacing:.5px;margin-bottom:10px;}
.bw-val{font-size:26px;font-weight:900;margin-bottom:3px;}.bw-date{font-size:11px;color:var(--mu);margin-bottom:8px;}
.bw-chips{display:flex;flex-wrap:wrap;gap:4px;}
.bw-chip{background:var(--gbg);color:var(--green);border-radius:20px;padding:2px 9px;font-size:11px;font-weight:700;}

/* YEARLY */
.yr-stats{display:grid;grid-template-columns:repeat(4,1fr);gap:14px;margin-bottom:18px;}
.yr-grid{display:grid;grid-template-columns:1fr 1fr;gap:14px;margin-bottom:18px;}

/* SUGGESTIONS */
.sug-item{display:flex;gap:14px;padding:16px;background:var(--bg);border-radius:12px;border:1px solid var(--bdr);margin-bottom:10px;}
.sug-ico{font-size:24px;flex-shrink:0;margin-top:1px;}.sug-txt{font-size:13px;line-height:1.65;}

/* PROFILE */
.profile-grid{display:grid;grid-template-columns:280px 1fr;gap:16px;}
.pf-avatar{width:80px;height:80px;background:var(--green);border-radius:50%;display:flex;align-items:center;justify-content:center;font-size:32px;font-weight:900;color:#fff;margin:0 auto 14px;}
.pf-field{display:flex;flex-direction:column;gap:6px;margin-bottom:14px;}
.pf-field label{font-size:12px;font-weight:700;color:var(--txt);}
.pf-field input{border:1.5px solid var(--bdr2);border-radius:10px;padding:11px 14px;font-size:14px;color:var(--txt);outline:none;transition:border-color .2s;background:var(--bg);}
.pf-field input:focus{border-color:var(--green2);}
.pf-save{background:var(--green);color:#fff;border:none;border-radius:10px;padding:11px 24px;font-weight:800;font-size:14px;transition:background .2s;}
.pf-save:hover{background:#15803d;}
.pf-stat-row{display:flex;justify-content:space-between;align-items:center;padding:11px 0;border-bottom:1px solid var(--bdr);font-size:13px;}
.pf-stat-row:last-child{border-bottom:none;}.pf-stat-val{font-size:17px;font-weight:900;color:var(--green);}
.toggle-row{display:flex;align-items:center;justify-content:space-between;padding:13px 0;border-bottom:1px solid var(--bdr);}
.toggle-row:last-child{border-bottom:none;}
.tgl-title{font-size:13px;font-weight:700;}.tgl-sub{font-size:11px;color:var(--mu);margin-top:3px;}
.toggle{width:44px;height:24px;background:var(--bdr2);border-radius:12px;position:relative;border:none;transition:background .2s;flex-shrink:0;}
.toggle.on{background:var(--green);}
.toggle::after{content:'';position:absolute;width:18px;height:18px;background:#fff;border-radius:50%;top:3px;left:3px;transition:left .2s;box-shadow:0 1px 3px rgba(0,0,0,.2);}
.toggle.on::after{left:23px;}

/* TIPS */
.tips-grid{display:grid;grid-template-columns:repeat(2,1fr);gap:14px;}
.tip-card{background:var(--card);border:1px solid var(--bdr);border-radius:var(--r);padding:20px;box-shadow:var(--sh);}
.tip-head{display:flex;align-items:flex-start;gap:12px;margin-bottom:12px;}
.tip-icon-box{width:42px;height:42px;background:var(--gbg);border-radius:10px;display:flex;align-items:center;justify-content:center;font-size:20px;flex-shrink:0;}
.tip-title{font-size:15px;font-weight:800;}.tip-desc{font-size:13px;color:var(--mu);line-height:1.65;margin-bottom:10px;}
.tip-foot{display:flex;align-items:center;justify-content:space-between;}
.impact-badge{display:inline-flex;align-items:center;gap:5px;font-size:12px;font-weight:700;padding:3px 10px;border-radius:20px;}
.impact-High{background:#fee2e2;color:var(--red);}.impact-Medium{background:#fef3c7;color:var(--amber);}.impact-Low{background:var(--gbg);color:var(--green);}
.tip-saving{font-size:11px;color:var(--green);font-weight:700;font-family:'JetBrains Mono',monospace;}

/* HISTORY */
.hist-table{width:100%;border-collapse:collapse;}
.hist-table th{font-size:11px;font-weight:700;text-transform:uppercase;letter-spacing:.5px;color:var(--mu);padding:8px 12px;text-align:left;border-bottom:2px solid var(--bdr);}
.hist-table td{padding:12px 12px;border-bottom:1px solid var(--bdr);font-size:13px;}
.hist-table tr:last-child td{border-bottom:none;}.hist-table tr:hover td{background:var(--bg);}
.hist-apps{display:flex;flex-wrap:wrap;gap:4px;}
.hist-chip{background:var(--gbg);color:var(--green);border-radius:20px;padding:2px 9px;font-size:11px;font-weight:700;}
.co2-hi{color:var(--red);font-weight:800;}.co2-lo{color:var(--green);font-weight:800;}.co2-mid{color:var(--amber);font-weight:800;}

/* TOAST */
.toast{position:fixed;bottom:24px;right:24px;z-index:999;background:var(--green);color:#fff;padding:12px 20px;border-radius:10px;font-weight:800;font-size:13px;box-shadow:var(--shm);animation:toastIn .3s ease;}
@keyframes toastIn{from{transform:translateY(12px);opacity:0;}to{transform:translateY(0);opacity:1;}}
.ctt{background:var(--card);border:1px solid var(--bdr);border-radius:10px;padding:10px 14px;box-shadow:var(--shm);font-size:12px;}
.ctt-l{color:var(--mu);margin-bottom:3px;}.ctt-v{font-size:16px;font-weight:900;color:var(--green);}

/* LIVE TRACKER */
code{font-family:'JetBrains Mono',monospace;}

@media(max-width:1100px){
  .stat-row,.rep-stats,.goals-grid,.yr-stats,.profile-grid{grid-template-columns:repeat(2,1fr);}
  .dash-grid,.dash-bot,.log-layout,.tips-grid,.rep-grid,.bw-grid,.yr-grid{grid-template-columns:1fr;}
  .sidebar{display:none;}.content{margin-left:0;}
}`;
}

const CT = ({ active, payload, label }) => active && payload?.length ? (
  <div className="ctt"><div className="ctt-l">{label}</div><div className="ctt-v">{payload[0].value} g CO₂</div></div>
) : null;

// ─── AUTH ────────────────────────────────────────────────────────────────────
function Auth({ onLogin }) {
  const [tab, setTab] = useState("login");
  const [f, setF] = useState({ name:"", email:"", password:"" });
  const [err, setErr] = useState("");
  const set = k => e => setF(p => ({ ...p, [k]: e.target.value }));

  const [busy, setBusy] = useState(false);

  const submit = async () => {
    setErr("");
    if (!f.email.trim() || !f.password.trim()) { setErr("Email and password are required."); return; }
    if (!/\S+@\S+\.\S+/.test(f.email)) { setErr("Please enter a valid email address."); return; }
    if (f.password.length < 6) { setErr("Password must be at least 6 characters."); return; }
    if (tab === "register" && !f.name.trim()) { setErr("Please enter your name."); return; }
    setBusy(true);
    try {
      const endpoint = tab === "register" ? "/auth/register" : "/auth/login";
      const body = tab === "register"
        ? { name: f.name.trim(), email: f.email.trim(), password: f.password }
        : { email: f.email.trim(), password: f.password };
      const data = await api("POST", endpoint, body);
      TokenStore.set(data.token);
      onLogin(data.user);
    } catch (e) {
      setErr(e.message || "Something went wrong. Please try again.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="auth">
      <div className="auth-panel">
        <div className="ap-logo">
          <div className="ap-icon">🌿</div>
          <div><div className="ap-name">EcoTracker</div><div className="ap-sub">Carbon Footprint</div></div>
        </div>
        <div className="ap-headline">Track your<br /><em>digital carbon</em><br />footprint</div>
        <div className="ap-body">Log every app you use and see exactly how much CO₂ your internet habits generate each day.</div>
        <div className="ap-facts">
          <div className="ap-fact"><span className="apf-icon">📺</span><div className="apf-text"><strong>1 hr YouTube HD</strong> = ~36g CO₂</div></div>
          <div className="ap-fact"><span className="apf-icon">📹</span><div className="apf-text"><strong>1 hr Zoom with video</strong> = ~50g CO₂</div></div>
          <div className="ap-fact"><span className="apf-icon">🌍</span><div className="apf-text">The internet emits <strong>~4%</strong> of global CO₂</div></div>
        </div>
      </div>
      <div className="auth-form-side">
        <div className="auth-box">
          <div className="auth-box-title">{tab === "login" ? "Welcome back 👋" : "Join EcoTracker 🌿"}</div>
          <div className="auth-box-sub">{tab === "login" ? "Sign in to track your carbon footprint" : "Start reducing your digital emissions today"}</div>
          <div className="auth-tabs">
            <button className={`auth-tab ${tab === "login" ? "on" : ""}`} onClick={() => { setTab("login"); setErr(""); }}>Sign In</button>
            <button className={`auth-tab ${tab === "register" ? "on" : ""}`} onClick={() => { setTab("register"); setErr(""); }}>Register</button>
          </div>
          {tab === "register" && <div className="af"><label>Full Name</label><input placeholder="Your full name" value={f.name} onChange={set("name")} /></div>}
          <div className="af"><label>Email Address</label><input type="email" placeholder="you@email.com" value={f.email} onChange={set("email")} /></div>
          <div className="af"><label>Password</label><input type="password" placeholder="Min 6 characters" value={f.password} onChange={set("password")} onKeyDown={e => e.key === "Enter" && submit()} /></div>
          {err && <div className="auth-err">⚠️ {err}</div>}
          <button className="auth-cta" onClick={submit} disabled={busy}>{busy ? "Please wait…" : tab === "login" ? "Sign In →" : "Create Account →"}</button>
          <div className="auth-hint">
            {tab === "login" ? <><span>No account? </span><span className="auth-link" onClick={() => { setTab("register"); setErr(""); }}>Register free</span></> : <><span>Have an account? </span><span className="auth-link" onClick={() => { setTab("login"); setErr(""); }}>Sign in</span></>}
          </div>
        </div>
      </div>
    </div>
  );
}

// ─── SIDEBAR ─────────────────────────────────────────────────────────────────
function Sidebar({ page, setPage, user, onLogout, dark, onToggleDark }) {
  const NAV = [
    { section: "Track" },
    { id:"log",       icon:"➕", label:"Log Apps" },
    { id:"dashboard", icon:"📊", label:"Dashboard" },
    { section: "Insights" },
    { id:"goals",     icon:"🎯", label:"Goals" },
    { id:"reports",   icon:"📈", label:"Reports" },
    { id:"yearly",    icon:"📅", label:"Yearly Summary" },
    { section: "Tools" },
    { id:"suggest",   icon:"🧠", label:"Smart Suggestions" },
    { id:"tips",      icon:"💡", label:"Eco Tips" },
    { id:"history",   icon:"📋", label:"History" },
    { section: "Account" },
    { id:"profile",   icon:"👤", label:"Profile" },
  ];
  return (
    <aside className="sidebar">
      <div className="sb-brand">
        <div className="sb-icon">🌿</div>
        <div><div className="sb-name">EcoTracker</div><div className="sb-sub">Carbon Footprint</div></div>
      </div>
      <nav className="sb-nav">
        {NAV.map((n, i) => n.section
          ? <div key={i} className="sb-section">{n.section}</div>
          : <button key={n.id} className={`sb-item ${page === n.id ? "on" : ""}`} onClick={() => setPage(n.id)}>
              <span className="sb-icon2">{n.icon}</span>{n.label}
            </button>
        )}
      </nav>
      <LiveTracker onAutoSession={() => {}} />
      <div className="sb-foot">
        <div className="sb-user">
          <div className="sb-avatar">{user.name?.[0]?.toUpperCase()}</div>
          <div style={{ minWidth:0 }}>
            <div className="sb-uname">{user.name}</div>
            <div className="sb-uemail">{user.email}</div>
          </div>
          <div className="sb-actions">
            <button className="sb-btn" title={dark ? "Light mode" : "Dark mode"} onClick={onToggleDark}>{dark ? "☀️" : "🌙"}</button>
            <button className="sb-btn" title="Sign out" onClick={onLogout}>⏻</button>
          </div>
        </div>
      </div>
    </aside>
  );
}

// ─── LOG PAGE ────────────────────────────────────────────────────────────────
function LogPage({ onSubmit }) {
  const [cat, setCat] = useState("All");
  const [search, setSearch] = useState("");
  const [selected, setSelected] = useState({});
  const visible = APP_LIST.filter(a => (cat === "All" || a.category === cat) && a.name.toLowerCase().includes(search.toLowerCase()));
  const toggleApp = id => setSelected(p => { if (p[id] !== undefined) { const n = { ...p }; delete n[id]; return n; } return { ...p, [id]:"" }; });
  const setHours = (id, val) => setSelected(p => ({ ...p, [id]: val }));
  const selList = Object.keys(selected);
  const totalCO2g = selList.reduce((sum, id) => { const app = APP_LIST.find(a => a.id === id); return sum + (app ? app.factor * (parseFloat(selected[id]) || 0) : 0) * 1000; }, 0);
  const canSubmit = selList.length > 0 && selList.every(id => parseFloat(selected[id]) > 0);

  const handleSubmit = () => {
    const now = new Date();
    const entry = {
      id: Date.now(),
      date: fmtDate(now), time: fmtTime(now), rawDate: now.toISOString(),
      apps: selList.map(id => { const app = APP_LIST.find(a => a.id === id); const h = parseFloat(selected[id]); return { id, name:app.name, icon:app.icon, category:app.category, hours:h, co2g: +(app.factor * h * 1000).toFixed(2) }; }),
      totalCO2g: +totalCO2g.toFixed(2),
    };
    onSubmit(entry);
    setSelected({});
  };

  return (
    <div className="log-layout">
      <div className="card card-inner">
        <div className="ct">Select Apps Used Today</div>
        <div className="cs">CO₂ factors sourced from IEA & The Shift Project (2023)</div>
        <div className="search-row"><span>🔍</span><input placeholder="Search apps..." value={search} onChange={e => setSearch(e.target.value)} /></div>
        <div className="cat-row">{CATEGORIES.map(c => <button key={c} className={`cat-pill ${cat === c ? "on" : ""}`} onClick={() => setCat(c)}>{c}</button>)}</div>
        <div className="app-grid">
          {visible.map(app => (
            <div key={app.id} className={`app-tile ${selected[app.id] !== undefined ? "sel" : ""}`} onClick={() => toggleApp(app.id)}>
              <div className="at-icon" style={{ background: app.color + "22" }}>{app.icon}</div>
              <div style={{ flex:1, minWidth:0 }}><div className="at-name">{app.name}</div><div className="at-cat">{app.category}</div><div className="at-factor">{(app.factor * 1000).toFixed(0)}g CO₂/hr</div></div>
              <div className="at-check">{selected[app.id] !== undefined ? "✓" : ""}</div>
            </div>
          ))}
        </div>
      </div>
      <div>
        <div className="card card-inner" style={{ marginBottom:14 }}>
          <div style={{ display:"flex", alignItems:"center", justifyContent:"space-between", marginBottom:12 }}>
            <div style={{ fontSize:13, fontWeight:800, color:"var(--green)" }}>📱 {selList.length} app{selList.length !== 1 ? "s" : ""} selected</div>
            {selList.length > 0 && <button style={{ fontSize:11, color:"var(--mu)", background:"none", border:"none" }} onClick={() => setSelected({})}>Clear all</button>}
          </div>
          {selList.length === 0 ? (
            <div className="empty-state"><div className="es-icon">👆</div><p>Select apps from the left panel, then enter how many hours you used each one.</p></div>
          ) : (
            <div className="panel-scroll">
              {selList.map(id => {
                const app = APP_LIST.find(a => a.id === id);
                const hrs = parseFloat(selected[id]) || 0;
                return (
                  <div key={id} className="sel-app-row">
                    <span className="sar-icon">{app.icon}</span>
                    <span className="sar-name">{app.name}</span>
                    <div className="sar-input-wrap">
                      <input className="sar-input" type="number" min="0.1" max="24" step="0.5" placeholder="0" value={selected[id]} onChange={e => setHours(id, e.target.value)} />
                      <span className="sar-unit">hrs</span>
                    </div>
                    <span className="sar-co2">{hrs > 0 ? `${(app.factor * hrs * 1000).toFixed(1)}g` : "—"}</span>
                    <button className="sar-remove" onClick={() => toggleApp(id)}>×</button>
                  </div>
                );
              })}
            </div>
          )}
          <div className="co2-box">
            <div>
              <div className="co2-lbl">Total CO₂ Emission</div>
              <div><span className="co2-val">{totalCO2g.toFixed(1)}</span><span className="co2-unit"> g CO₂</span></div>
              <div className="co2-eq">= {(totalCO2g / 1000).toFixed(3)} kg CO₂</div>
              {totalCO2g > 0 && <div className="co2-eq">≈ driving {(totalCO2g / 120).toFixed(2)} km by car</div>}
            </div>
            <div className="co2-icon">🌿</div>
          </div>
          <button className="log-btn" onClick={handleSubmit} disabled={!canSubmit}>{canSubmit ? "→ Save & Calculate" : selList.length > 0 ? "Enter hours for all apps" : "Select apps first"}</button>
        </div>
        <div className="card card-inner">
          <div className="ct" style={{ marginBottom:12 }}>Emission Reference</div>
          {APP_LIST.map(a => (
            <div key={a.id} style={{ display:"flex", justifyContent:"space-between", padding:"5px 0", borderBottom:"1px solid var(--bdr)", fontSize:12 }}>
              <span>{a.icon} {a.name}</span>
              <span style={{ color:"var(--green)", fontWeight:700, fontFamily:"'JetBrains Mono',monospace" }}>{(a.factor * 1000).toFixed(0)}g/hr</span>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

// ─── DASHBOARD ───────────────────────────────────────────────────────────────
function Dashboard({ entries }) {
  if (!entries.length) return (
    <div className="dash-empty"><div className="dash-empty-icon">📊</div><h3>No data yet</h3>
      <p>Go to <strong>Log Apps</strong>, select apps, enter hours and save. Your dashboard builds from your real entries.</p></div>
  );
  const totalCO2 = entries.reduce((s, e) => s + e.totalCO2g, 0);
  const totalHrs = entries.reduce((s, e) => s + e.apps.reduce((ss, a) => ss + a.hours, 0), 0);
  const latest = entries[entries.length - 1];
  const grade = getGrade(latest.totalCO2g);
  const trendData = entries.map((e, i) => ({ label:`#${i+1}`, co2g: +e.totalCO2g.toFixed(1) }));
  const catTotals = {};
  entries.forEach(e => e.apps.forEach(a => { catTotals[a.category] = (catTotals[a.category] || 0) + a.co2g; }));
  const pieData = Object.entries(catTotals).map(([name, value]) => ({ name, value: +value.toFixed(1), color: CAT_COLORS[name] || "#999" }));
  const totalPie = pieData.reduce((s, p) => s + p.value, 0);
  const appTotals = {};
  entries.forEach(e => e.apps.forEach(a => { appTotals[a.id] = appTotals[a.id] || { name:a.name, icon:a.icon, co2:0 }; appTotals[a.id].co2 += a.co2g; }));
  const topApps = Object.values(appTotals).sort((a, b) => b.co2 - a.co2).slice(0, 6);
  const maxCO2 = topApps[0]?.co2 || 1;

  return (
    <>
      <div className="ph"><div className="ph-title">Carbon Footprint Dashboard</div><div className="ph-sub">{entries.length} session{entries.length !== 1 ? "s" : ""} logged</div></div>
      <div className="stat-row">
        {[
          { icon:"🌿", label:"Total CO₂ Logged", val:`${totalCO2.toFixed(1)}g`, bg:"#dcfce7" },
          { icon:"📱", label:"Total App Hours",   val:`${totalHrs.toFixed(1)} hrs`, bg:"#dbeafe" },
          { icon:"📊", label:"Avg per Session",    val:`${(totalCO2/entries.length).toFixed(1)}g`, bg:"#fef3c7" },
          { icon:"🏅", label:"Latest Score",        val:grade.g, bg:"#fce7f3", vc:grade.c },
        ].map((s, i) => (
          <div key={i} className="stat-card">
            <div className="sc-icon-wrap" style={{ background:s.bg }}>{s.icon}</div>
            <div className="sc-val" style={s.vc ? { color:s.vc } : {}}>{s.val}</div>
            <div className="sc-lbl">{s.label}</div>
          </div>
        ))}
      </div>
      <div className="dash-grid">
        <div className="card card-inner">
          <div className="ct">CO₂ per Session</div><div className="cs">Each bar = one saved log entry</div>
          <ResponsiveContainer width="100%" height={200}>
            <BarChart data={trendData} barSize={32}><CartesianGrid strokeDasharray="3 3" stroke="rgba(128,128,128,.1)" />
              <XAxis dataKey="label" tick={{ fontSize:11 }} axisLine={false} tickLine={false} />
              <YAxis tick={{ fontSize:11 }} axisLine={false} tickLine={false} />
              <Tooltip content={<CT />} /><Bar dataKey="co2g" fill="#22c55e" radius={[6,6,0,0]} />
            </BarChart>
          </ResponsiveContainer>
        </div>
        <div className="card card-inner">
          <div className="ct">Emissions by Category</div><div className="cs">All-time breakdown</div>
          {pieData.length === 0 ? <div style={{ textAlign:"center", padding:40, color:"var(--mu)" }}>No data yet</div> : (
            <>
              <ResponsiveContainer width="100%" height={140}><PieChart><Pie data={pieData} cx="50%" cy="50%" innerRadius={35} outerRadius={60} dataKey="value" strokeWidth={0}>{pieData.map((p, i) => <Cell key={i} fill={p.color} />)}</Pie></PieChart></ResponsiveContainer>
              {pieData.map((p, i) => (
                <div key={i} style={{ display:"flex", justifyContent:"space-between", padding:"5px 0", borderBottom:"1px solid var(--bdr)", fontSize:12 }}>
                  <div style={{ display:"flex", alignItems:"center", gap:7 }}><div style={{ width:9, height:9, borderRadius:"50%", background:p.color }} /><span style={{ color:"var(--mu)" }}>{p.name}</span></div>
                  <span style={{ fontWeight:700 }}>{Math.round(p.value/totalPie*100)}% · {p.value}g</span>
                </div>
              ))}
            </>
          )}
        </div>
      </div>
      <div className="dash-bot">
        <div className="card card-inner">
          <div className="ct">Top Apps by CO₂</div><div className="cs">Highest emitting apps</div>
          {topApps.map((a, i) => (
            <div key={i} style={{ display:"flex", alignItems:"center", gap:10, marginBottom:10, fontSize:13 }}>
              <span style={{ fontSize:16, width:24, textAlign:"center" }}>{a.icon}</span>
              <span style={{ flex:1, color:"var(--mu)" }}>{a.name}</span>
              <div style={{ width:80, height:6, background:"var(--bg)", borderRadius:3 }}><div style={{ width:`${(a.co2/maxCO2)*100}%`, height:6, background:"var(--green2)", borderRadius:3 }} /></div>
              <span style={{ fontWeight:800, color:"var(--green)", fontFamily:"'JetBrains Mono',monospace", fontSize:12, minWidth:48, textAlign:"right" }}>{a.co2.toFixed(1)}g</span>
            </div>
          ))}
        </div>
        <div className="card card-inner">
          <div className="ct">Latest Session</div><div className="cs">{latest.date} · {latest.time}</div>
          <div style={{ textAlign:"center", padding:"14px 0" }}>
            <div style={{ fontSize:60, fontWeight:900, color:grade.c }}>{grade.g}</div>
            <div style={{ color:grade.c, fontWeight:800, marginTop:4 }}>{grade.t}</div>
            <div style={{ fontSize:12, color:"var(--mu)", marginTop:8 }}>{latest.totalCO2g.toFixed(1)}g CO₂ emitted</div>
          </div>
          <div style={{ background:"var(--bg)", borderRadius:10, padding:12 }}>
            <div style={{ fontSize:12, fontWeight:700, marginBottom:7 }}>Apps logged:</div>
            <div style={{ display:"flex", flexWrap:"wrap", gap:5 }}>
              {latest.apps.map((a, i) => <span key={i} style={{ background:"var(--gbg)", color:"var(--green)", borderRadius:20, padding:"2px 9px", fontSize:11, fontWeight:700 }}>{a.icon} {a.name} · {a.hours}h</span>)}
            </div>
          </div>
        </div>
      </div>
    </>
  );
}

// ─── GOALS ───────────────────────────────────────────────────────────────────
function GoalsPage({ entries, goal, onSaveGoal }) {
  const [inp, setInp] = useState(String(goal.daily));
  const presets = [40, 60, 80, 100, 150];
  const dayMap = useMemo(() => groupByDate(entries), [entries]);
  const todayStr = fmtDate(new Date());
  const todayCO2 = dayMap[todayStr] || 0;
  const pct = Math.min(100, (todayCO2 / goal.daily) * 100);
  const barColor = pct < 60 ? "#22c55e" : pct < 85 ? "#d97706" : "#dc2626";
  const exceeded = todayCO2 > goal.daily;

  const streak = useMemo(() => {
    let count = 0;
    for (let i = 0; i < 60; i++) {
      const d = new Date(); d.setDate(d.getDate() - i);
      const v = dayMap[fmtDate(d)];
      if (v === undefined) { if (i === 0) continue; else break; }
      if (v <= goal.daily) count++; else break;
    }
    return count;
  }, [dayMap, goal.daily]);

  const bestStreak = useMemo(() => {
    const keys = Object.keys(dayMap).sort();
    let best = 0, cur = 0;
    keys.forEach(k => { if (dayMap[k] <= goal.daily) { cur++; best = Math.max(best, cur); } else cur = 0; });
    return best;
  }, [dayMap, goal.daily]);

  const daysLogged = Object.keys(dayMap).length;
  const daysMet = Object.values(dayMap).filter(v => v <= goal.daily).length;
  const allAvg = daysLogged ? (Object.values(dayMap).reduce((a, b) => a + b, 0) / daysLogged).toFixed(1) : 0;

  const last7 = useMemo(() => Array.from({ length:7 }, (_, i) => {
    const d = new Date(); d.setDate(d.getDate() - (6 - i));
    const k = fmtDate(d); return { short:fmtShort(d), key:k, val:dayMap[k] ?? null };
  }), [dayMap]);

  const hintText = v => { const n = parseFloat(v); if (n <= 40) return "🌟 World-class — below global sustainable target"; if (n <= 60) return "🌿 At the global fair share"; if (n <= 80) return "👍 Good starting target"; if (n <= 120) return "⚠️ Moderate — aim to reduce"; return "🔴 High — reduce step by step"; };

  return (
    <>
      <div className="ph"><div className="ph-title">Goals & Daily Target</div><div className="ph-sub">Set your daily CO₂ limit and build eco-streaks</div></div>
      <div className="goals-grid">
        <div className="card card-inner">
          <div className="ct">🎯 Set Daily CO₂ Target</div>
          <div style={{ fontSize:11, color:"var(--mu)", marginBottom:14, lineHeight:1.6 }}>🌍 Global avg: ~200g/day · 🇮🇳 India avg: ~120g/day · ✅ Sustainable: &lt;60g/day</div>
          <div style={{ display:"flex", alignItems:"center", gap:10, marginBottom:10 }}>
            <input className="goal-inp" type="number" min="5" max="1000" value={inp} onChange={e => setInp(e.target.value)} />
            <span style={{ fontSize:13, fontWeight:700, color:"var(--mu)", whiteSpace:"nowrap" }}>g CO₂/day</span>
          </div>
          <div style={{ fontSize:11, color:"var(--mu)", marginBottom:10 }}>{hintText(inp)}</div>
          <div className="preset-row">{presets.map(p => <button key={p} className={`preset-btn ${parseFloat(inp) === p ? "on" : ""}`} onClick={() => setInp(String(p))}>{p}g</button>)}</div>
          <button className="save-goal-btn" onClick={() => { const v = parseFloat(inp); if (v >= 5 && v <= 1000) onSaveGoal({ daily:v }); }}>Save Target</button>
        </div>
        <div className="card card-inner">
          <div className="ct">📅 Today&apos;s Progress</div><div className="cs">{todayStr}</div>
          <div style={{ display:"flex", justifyContent:"space-between", alignItems:"flex-end", marginBottom:4 }}>
            <div><div style={{ fontSize:34, fontWeight:900, color:barColor, lineHeight:1 }}>{todayCO2.toFixed(1)}g</div><div style={{ fontSize:11, color:"var(--mu)", marginTop:3 }}>Target: {goal.daily}g CO₂</div></div>
            <div style={{ textAlign:"right" }}><div style={{ fontSize:26, fontWeight:900, color:barColor }}>{pct.toFixed(0)}%</div><div style={{ fontSize:10, color:"var(--mu)" }}>of daily limit</div></div>
          </div>
          <div className="prog-bar-bg"><div className="prog-bar-fill" style={{ width:`${pct}%`, background:barColor }} /></div>
          <div style={{ fontSize:12, fontWeight:700, color:barColor, marginBottom:16 }}>
            {todayCO2 === 0 ? "No logs today — go log your apps!" : exceeded ? `⚠️ Exceeded by ${(todayCO2 - goal.daily).toFixed(1)}g` : `✅ ${(goal.daily - todayCO2).toFixed(1)}g remaining today`}
          </div>
          <div style={{ display:"grid", gridTemplateColumns:"repeat(3,1fr)", gap:10 }}>
            {[{v:`${streak}🔥`,l:"Current Streak"},{v:bestStreak,l:"Best Streak"},{v:`${daysLogged?Math.round(daysMet/daysLogged*100):0}%`,l:"Goal Met Rate"}].map((s,i)=>(
              <div key={i} style={{ textAlign:"center", background:"var(--bg)", borderRadius:10, padding:"12px 6px" }}>
                <div style={{ fontSize:18, fontWeight:900 }}>{s.v}</div>
                <div style={{ fontSize:10, color:"var(--mu)", marginTop:2 }}>{s.l}</div>
              </div>
            ))}
          </div>
        </div>
      </div>
      <div className="card card-inner" style={{ marginBottom:18 }}>
        <div className="ct">📆 Last 7 Days</div><div className="cs">Green = met goal · Red = missed · Grey = no log</div>
        <div style={{ display:"grid", gridTemplateColumns:"repeat(7,1fr)", gap:8, marginTop:4 }}>
          {last7.map((d, i) => {
            const met = d.val !== null && d.val <= goal.daily;
            const bg = d.val === null ? "var(--bg)" : met ? "var(--gbg)" : "#fee2e2";
            const color = d.val === null ? "var(--li)" : met ? "var(--green)" : "var(--red)";
            return (
              <div key={i} style={{ textAlign:"center", background:bg, borderRadius:10, padding:"10px 4px", border:`1.5px solid ${d.val===null?"var(--bdr)":met?"var(--gmid)":"#fecaca"}` }}>
                <div style={{ fontSize:10, color:"var(--mu)", marginBottom:5 }}>{d.short}</div>
                <div style={{ fontSize:d.val===null?18:14, fontWeight:900, color }}>{d.val === null ? "—" : `${d.val.toFixed(0)}g`}</div>
                <div style={{ fontSize:11, marginTop:3 }}>{d.val === null ? "" : met ? "✅" : "❌"}</div>
              </div>
            );
          })}
        </div>
      </div>
      <div style={{ display:"grid", gridTemplateColumns:"1fr 1fr", gap:16 }}>
        <div className="card card-inner">
          <div className="ct" style={{ marginBottom:14 }}>🏆 Your Eco Stats</div>
          {[{ico:"🔥",n:"Current eco-streak",v:streak,l:"days"},{ico:"⭐",n:"Best streak ever",v:bestStreak,l:"days"},{ico:"📅",n:"Total days logged",v:daysLogged,l:"days"},{ico:"✅",n:"Goals achieved",v:`${daysMet}/${daysLogged}`,l:""},{ico:"📊",n:"All-time daily avg",v:`${allAvg}g`,l:"CO₂"}].map((s,i)=>(
            <div key={i} className="streak-row"><span className="streak-ico">{s.ico}</span><span className="streak-name">{s.n}</span><div style={{ textAlign:"right" }}><div className="streak-val">{s.v}</div><div className="streak-lbl">{s.l}</div></div></div>
          ))}
        </div>
        <div className="card card-inner">
          <div className="ct" style={{ marginBottom:14 }}>📋 Daily History</div>
          {Object.keys(dayMap).length === 0
            ? <div style={{ color:"var(--mu)", fontSize:13, textAlign:"center", padding:"20px 0" }}>No data yet</div>
            : Object.entries(dayMap).sort((a,b)=>b[0]>a[0]?1:-1).slice(0,10).map(([date,val],i)=>(
              <div key={i} style={{ display:"flex", justifyContent:"space-between", alignItems:"center", padding:"8px 0", borderBottom:"1px solid var(--bdr)", fontSize:12 }}>
                <span style={{ color:"var(--mu)" }}>{date}</span>
                <span style={{ fontWeight:800, color:val<=goal.daily?"var(--green)":"var(--red)" }}>{val.toFixed(1)}g</span>
                <span style={{ background:val<=goal.daily?"var(--gbg)":"#fee2e2", color:val<=goal.daily?"var(--green)":"var(--red)", borderRadius:20, padding:"2px 8px", fontSize:11, fontWeight:700 }}>{val<=goal.daily?"✅ Met":"❌ Missed"}</span>
              </div>
            ))}
        </div>
      </div>
    </>
  );
}

// ─── REPORTS ─────────────────────────────────────────────────────────────────
function ReportsPage({ entries, goal }) {
  const [view, setView] = useState("weekly");
  const dayMap = useMemo(() => groupByDate(entries), [entries]);
  if (!entries.length) return <div className="dash-empty"><div className="dash-empty-icon">📈</div><h3>No data yet</h3><p>Log some sessions to see your reports.</p></div>;
  const weeklyMap = {};
  entries.forEach(e => { const k = getWeekKey(new Date(e.rawDate || e.date)); weeklyMap[k] = (weeklyMap[k] || 0) + e.totalCO2g; });
  const weeklyData = Object.entries(weeklyMap).map(([l,v]) => ({ label:l, co2g:+v.toFixed(1) })).slice(-8);
  const monthlyMap = {};
  entries.forEach(e => { const k = getMonthKey(new Date(e.rawDate || e.date)); monthlyMap[k] = (monthlyMap[k] || 0) + e.totalCO2g; });
  const monthlyData = Object.entries(monthlyMap).map(([l,v]) => ({ label:l, co2g:+v.toFixed(1) })).slice(-6);
  const chartData = view === "weekly" ? weeklyData : monthlyData;

  const now = new Date();
  const periodEntries = view === "weekly"
    ? entries.filter(e => (Date.now() - new Date(e.rawDate || e.date).getTime()) < 7 * 86400000)
    : entries.filter(e => { const d = new Date(e.rawDate||e.date); return d.getMonth()===now.getMonth()&&d.getFullYear()===now.getFullYear(); });
  const periodTotal = periodEntries.reduce((s,e) => s + e.totalCO2g, 0);
  const periodSess  = periodEntries.length;
  const periodAvg   = periodSess ? periodTotal / periodSess : 0;

  const trendData = Array.from({ length:14 }, (_, i) => {
    const d = new Date(); d.setDate(d.getDate() - (13 - i));
    return { label: fmtShort(d), co2g: +(dayMap[fmtDate(d)] || 0).toFixed(1) };
  });

  const catMap = {};
  periodEntries.forEach(e => e.apps.forEach(a => { catMap[a.category] = (catMap[a.category]||0) + a.co2g; }));
  const catData = Object.entries(catMap).map(([n,v]) => ({ name:n, value:+v.toFixed(1), color:CAT_COLORS[n]||"#999" }));
  const catTotal = catData.reduce((s,c) => s + c.value, 0);

  const dayEntries = Object.entries(dayMap);
  const bestDay  = dayEntries.length ? dayEntries.reduce((a,b) => a[1]<b[1]?a:b) : null;
  const worstDay = dayEntries.length ? dayEntries.reduce((a,b) => a[1]>b[1]?a:b) : null;

  return (
    <>
      <div className="ph"><div className="ph-title">Reports</div><div className="ph-sub">Weekly and monthly CO₂ analysis</div></div>
      <div className="rep-tabs">
        <button className={`rep-tab ${view==="weekly"?"on":""}`} onClick={() => setView("weekly")}>📅 Weekly</button>
        <button className={`rep-tab ${view==="monthly"?"on":""}`} onClick={() => setView("monthly")}>📆 Monthly</button>
      </div>
      <div className="rep-stats">
        {[
          { icon:"🌿", val:`${periodTotal.toFixed(1)}g`,  lbl:view==="weekly"?"This Week's CO₂":"This Month's CO₂" },
          { icon:"📊", val:`${periodAvg.toFixed(1)}g`,   lbl:"Avg per Session" },
          { icon:"📱", val:periodSess,                     lbl:"Sessions Logged" },
          { icon:"🎯", val:view==="weekly"?7:new Date(now.getFullYear(),now.getMonth()+1,0).getDate(), lbl:"Days in Period" },
        ].map((s,i)=>(
          <div key={i} className="stat-card"><div className="sc-icon-wrap" style={{ background:"#f0fdf4" }}>{s.icon}</div><div className="sc-val">{s.val}</div><div className="sc-lbl">{s.lbl}</div></div>
        ))}
      </div>
      <div className="rep-grid">
        <div className="card card-inner">
          <div className="ct">{view==="weekly"?"Weekly CO₂ Totals":"Monthly CO₂ Totals"}</div><div className="cs">CO₂ per {view==="weekly"?"week":"month"}</div>
          {chartData.length===0 ? <div style={{ textAlign:"center", padding:40, color:"var(--mu)" }}>Not enough data yet</div> : (
            <ResponsiveContainer width="100%" height={200}><BarChart data={chartData} barSize={36}>
              <CartesianGrid strokeDasharray="3 3" stroke="rgba(128,128,128,.1)" /><XAxis dataKey="label" tick={{ fontSize:11 }} axisLine={false} tickLine={false} /><YAxis tick={{ fontSize:11 }} axisLine={false} tickLine={false} /><Tooltip content={<CT />} /><Bar dataKey="co2g" fill="#22c55e" radius={[6,6,0,0]} />
            </BarChart></ResponsiveContainer>
          )}
        </div>
        <div className="card card-inner">
          <div className="ct">Category Breakdown</div><div className="cs">{view==="weekly"?"This week":"This month"}</div>
          {catData.length > 0 ? (
            <>
              <ResponsiveContainer width="100%" height={120}><PieChart><Pie data={catData} cx="50%" cy="50%" innerRadius={28} outerRadius={52} dataKey="value" strokeWidth={0}>{catData.map((p,i)=><Cell key={i} fill={p.color}/>)}</Pie></PieChart></ResponsiveContainer>
              {catData.map((p,i)=>(
                <div key={i} style={{ display:"flex", justifyContent:"space-between", padding:"5px 0", borderBottom:"1px solid var(--bdr)", fontSize:12 }}>
                  <div style={{ display:"flex", alignItems:"center", gap:7 }}><div style={{ width:8, height:8, borderRadius:"50%", background:p.color }}/><span style={{ color:"var(--mu)" }}>{p.name}</span></div>
                  <span style={{ fontWeight:700 }}>{catTotal?Math.round(p.value/catTotal*100):0}% · {p.value}g</span>
                </div>
              ))}
            </>
          ) : <div style={{ textAlign:"center", padding:30, color:"var(--mu)" }}>Log this period to see</div>}
        </div>
      </div>
      <div className="card card-inner" style={{ marginBottom:18 }}>
        <div className="ct">📉 Daily Trend — Last 14 Days</div><div className="cs">Orange dashed line = your daily target ({goal.daily}g)</div>
        <ResponsiveContainer width="100%" height={200}>
          <AreaChart data={trendData}>
            <defs><linearGradient id="areaGrad" x1="0" y1="0" x2="0" y2="1"><stop offset="5%" stopColor="#22c55e" stopOpacity={.3}/><stop offset="95%" stopColor="#22c55e" stopOpacity={.02}/></linearGradient></defs>
            <CartesianGrid strokeDasharray="3 3" stroke="rgba(128,128,128,.1)" /><XAxis dataKey="label" tick={{ fontSize:10 }} axisLine={false} tickLine={false} /><YAxis tick={{ fontSize:11 }} axisLine={false} tickLine={false} /><Tooltip content={<CT />} />
            <ReferenceLine y={goal.daily} stroke="#f97316" strokeDasharray="5 4" label={{ value:`Target ${goal.daily}g`, position:"insideTopRight", fontSize:10, fill:"#f97316" }} />
            <Area type="monotone" dataKey="co2g" stroke="#22c55e" fill="url(#areaGrad)" strokeWidth={2.5} dot={{ fill:"#22c55e", r:3, strokeWidth:0 }} />
          </AreaChart>
        </ResponsiveContainer>
      </div>
      <div className="bw-grid">
        {[{title:"🌟 Best Day — Lowest CO₂",day:bestDay,color:"var(--green)"},{title:"🔴 Worst Day — Highest CO₂",day:worstDay,color:"var(--red)"}].map((bw,i)=>(
          <div key={i} className="card card-inner">
            <div className="bw-label" style={{ color:bw.color }}>{bw.title}</div>
            {bw.day ? (<><div className="bw-val" style={{ color:bw.color }}>{bw.day[1].toFixed(1)}g CO₂</div><div className="bw-date">{bw.day[0]}</div><div className="bw-chips">{entries.filter(e=>e.date===bw.day[0]).flatMap(e=>e.apps).map((a,j)=><span key={j} className="bw-chip">{a.icon} {a.name}</span>)}</div></>) : <div style={{ color:"var(--mu)", fontSize:12 }}>Not enough data</div>}
          </div>
        ))}
      </div>
    </>
  );
}

// ─── YEARLY SUMMARY ──────────────────────────────────────────────────────────
function YearlySummary({ entries }) {
  const thisYear = new Date().getFullYear();
  const [year, setYear] = useState(thisYear);
  const availYears = useMemo(() => {
    const ys = new Set(entries.map(e => new Date(e.rawDate || e.date).getFullYear()));
    return Array.from(ys).sort((a,b) => b-a);
  }, [entries]);

  if (!entries.length) return <div className="dash-empty"><div className="dash-empty-icon">📅</div><h3>No data yet</h3><p>Log sessions to see your yearly CO₂ summary.</p></div>;

  const yearEntries = entries.filter(e => new Date(e.rawDate||e.date).getFullYear() === year);
  const monthData = MONTHS.map((m, i) => {
    const ml = yearEntries.filter(e => new Date(e.rawDate||e.date).getMonth() === i);
    return { label:m, co2g:+ml.reduce((s,e) => s+e.totalCO2g, 0).toFixed(1), sessions:ml.length };
  });
  const yearTotal = yearEntries.reduce((s,e) => s + e.totalCO2g, 0);
  const yearSessions = yearEntries.length;
  const topMonth  = monthData.filter(m=>m.co2g>0).sort((a,b)=>b.co2g-a.co2g)[0];
  const bestMonth = monthData.filter(m=>m.co2g>0).sort((a,b)=>a.co2g-b.co2g)[0];

  const catMap = {};
  yearEntries.forEach(e => e.apps.forEach(a => { catMap[a.category] = (catMap[a.category]||0) + a.co2g; }));
  const catData  = Object.entries(catMap).map(([n,v]) => ({ name:n, value:+v.toFixed(1), color:CAT_COLORS[n]||"#999" }));
  const catTotal = catData.reduce((s,c) => s + c.value, 0);
  const trees  = (yearTotal/1000/21).toFixed(2);
  const km     = (yearTotal/120).toFixed(1);
  const phones = Math.round(yearTotal/8.22);

  return (
    <>
      <div className="ph">
        <div style={{ display:"flex", justifyContent:"space-between", alignItems:"center", flexWrap:"wrap", gap:10 }}>
          <div><div className="ph-title">Yearly Summary</div><div className="ph-sub">Month-by-month CO₂ breakdown for {year}</div></div>
          <select value={year} onChange={e=>setYear(Number(e.target.value))} style={{ border:"1.5px solid var(--bdr2)", borderRadius:9, padding:"8px 14px", background:"var(--card)", color:"var(--txt)", fontSize:14, fontWeight:700, outline:"none" }}>
            {availYears.map(y => <option key={y} value={y}>{y}</option>)}
          </select>
        </div>
      </div>
      <div className="yr-stats">
        {[{icon:"🌿",val:`${yearTotal.toFixed(1)}g`,lbl:"Total CO₂ This Year"},{icon:"📱",val:yearSessions,lbl:"Sessions Logged"},{icon:"📆",val:topMonth?.label||"—",lbl:"Highest Month"},{icon:"🌟",val:bestMonth?.label||"—",lbl:"Lowest Month"}].map((s,i)=>(
          <div key={i} className="stat-card"><div className="sc-icon-wrap" style={{ background:"#f0fdf4" }}>{s.icon}</div><div className="sc-val">{s.val}</div><div className="sc-lbl">{s.lbl}</div></div>
        ))}
      </div>
      <div className="card card-inner" style={{ marginBottom:18 }}>
        <div className="ct">Month-by-Month CO₂ — {year}</div><div className="cs">Red = highest · Green = lowest · Grey = no data</div>
        <ResponsiveContainer width="100%" height={220}>
          <BarChart data={monthData} barSize={28}><CartesianGrid strokeDasharray="3 3" stroke="rgba(128,128,128,.1)" />
            <XAxis dataKey="label" tick={{ fontSize:11 }} axisLine={false} tickLine={false} />
            <YAxis tick={{ fontSize:11 }} axisLine={false} tickLine={false} />
            <Tooltip content={<CT />} />
            <Bar dataKey="co2g" radius={[6,6,0,0]}>
              {monthData.map((m,i) => <Cell key={i} fill={m.co2g===0?"var(--bdr2)":m===topMonth?"#dc2626":m===bestMonth&&m.co2g>0?"#16a34a":"#22c55e"} />)}
            </Bar>
          </BarChart>
        </ResponsiveContainer>
        <div style={{ display:"flex", gap:16, marginTop:8, fontSize:11, color:"var(--mu)" }}>
          <span>🟢 Normal</span><span style={{ color:"#16a34a" }}>🟩 Best month</span><span style={{ color:"#dc2626" }}>🟥 Worst month</span><span>⬜ No data</span>
        </div>
      </div>
      <div className="yr-grid">
        <div className="card card-inner">
          <div className="ct">Category Breakdown — {year}</div><div className="cs">Which apps generated the most CO₂ this year</div>
          {catData.length > 0 ? (
            <>
              <ResponsiveContainer width="100%" height={130}><PieChart><Pie data={catData} cx="50%" cy="50%" innerRadius={30} outerRadius={56} dataKey="value" strokeWidth={0}>{catData.map((p,i)=><Cell key={i} fill={p.color}/>)}</Pie></PieChart></ResponsiveContainer>
              {catData.map((p,i)=>(
                <div key={i} style={{ display:"flex", justifyContent:"space-between", padding:"5px 0", borderBottom:"1px solid var(--bdr)", fontSize:12 }}>
                  <div style={{ display:"flex", alignItems:"center", gap:7 }}><div style={{ width:8, height:8, borderRadius:"50%", background:p.color }}/><span style={{ color:"var(--mu)" }}>{p.name}</span></div>
                  <span style={{ fontWeight:700 }}>{catTotal?Math.round(p.value/catTotal*100):0}% · {p.value.toFixed(1)}g</span>
                </div>
              ))}
            </>
          ) : <div style={{ textAlign:"center", padding:30, color:"var(--mu)" }}>No data for {year}</div>}
        </div>
        <div className="card card-inner">
          <div className="ct">🌍 Real-World Equivalents</div><div className="cs">What your {year} digital CO₂ equals in the real world</div>
          <div style={{ display:"flex", flexDirection:"column", gap:14, marginTop:8 }}>
            {[{ico:"🌳",v:trees,l:"Trees needed to absorb your annual digital CO₂",s:"1 tree absorbs ~21kg CO₂/yr"},
              {ico:"🚗",v:`${km} km`,l:"Distance driven by petrol car",s:"equivalent to your digital emissions"},
              {ico:"📱",v:phones,l:"Phone full charges",s:"equivalent energy that generated that CO₂"}].map((e,i)=>(
              <div key={i} style={{ display:"flex", alignItems:"center", gap:14, background:"var(--gbg)", border:"1.5px solid var(--gmid)", borderRadius:12, padding:"14px 16px" }}>
                <div style={{ fontSize:28, flex:"0 0 40px", textAlign:"center" }}>{e.ico}</div>
                <div><div style={{ fontSize:20, fontWeight:900, color:"var(--green)" }}>{e.v}</div><div style={{ fontSize:12, fontWeight:700, marginTop:1 }}>{e.l}</div><div style={{ fontSize:10, color:"var(--mu)", marginTop:2 }}>{e.s}</div></div>
              </div>
            ))}
          </div>
        </div>
      </div>
    </>
  );
}

// ─── SMART SUGGESTIONS ───────────────────────────────────────────────────────
function SmartSuggestions({ entries }) {
  const sugs = useMemo(() => generateSuggestions(entries), [entries]);
  const appStats = useMemo(() => {
    const m = {};
    entries.forEach(e => e.apps.forEach(a => {
      m[a.id] = m[a.id] || { name:a.name, icon:a.icon, hrs:0, co2:0, n:0 };
      m[a.id].hrs += a.hours; m[a.id].co2 += a.co2g; m[a.id].n += 1;
    }));
    return Object.values(m).sort((a,b) => b.co2-a.co2).slice(0, 8);
  }, [entries]);

  return (
    <>
      <div className="ph"><div className="ph-title">Smart Suggestions</div><div className="ph-sub">Personalized insights detected from your real usage patterns</div></div>
      {entries.length < 2 && <div style={{ background:"var(--gbg)", border:"1.5px solid var(--gmid)", borderRadius:11, padding:"14px 18px", marginBottom:18, fontSize:13, color:"var(--mu)" }}>💡 Log at least 2 sessions to unlock pattern-based personalized suggestions!</div>}
      <div style={{ marginBottom:20 }}>
        <div style={{ fontSize:15, fontWeight:800, marginBottom:12 }}>💡 Pattern Insights</div>
        {sugs.map((s, i) => <div key={i} className="sug-item"><div className="sug-ico">{s.icon}</div><div className="sug-txt">{s.text}</div></div>)}
      </div>
      {appStats.length > 0 && (
        <div className="card card-inner">
          <div className="ct">📊 Your App Usage Summary</div><div className="cs">Based on all your logged sessions</div>
          <table style={{ width:"100%", borderCollapse:"collapse" }}>
            <thead><tr>{["App","Sessions","Total Hrs","Total CO₂","Avg CO₂/session"].map(h => <th key={h} style={{ fontSize:11, fontWeight:700, textTransform:"uppercase", letterSpacing:".5px", color:"var(--mu)", padding:"8px 10px", textAlign:"left", borderBottom:"2px solid var(--bdr)" }}>{h}</th>)}</tr></thead>
            <tbody>{appStats.map((a, i) => (
              <tr key={i} style={{ borderBottom:"1px solid var(--bdr)" }}>
                <td style={{ padding:"10px", fontSize:13 }}>{a.icon} {a.name}</td>
                <td style={{ padding:"10px", fontSize:12, color:"var(--mu)" }}>{a.n}</td>
                <td style={{ padding:"10px", fontSize:12, color:"var(--mu)" }}>{a.hrs.toFixed(1)} hrs</td>
                <td style={{ padding:"10px", fontSize:12, fontWeight:800, color:"var(--green)", fontFamily:"'JetBrains Mono',monospace" }}>{a.co2.toFixed(1)}g</td>
                <td style={{ padding:"10px", fontSize:12, color:"var(--mu)" }}>{(a.co2/a.n).toFixed(1)}g</td>
              </tr>
            ))}</tbody>
          </table>
        </div>
      )}
    </>
  );
}

// ─── ECO TIPS ────────────────────────────────────────────────────────────────
function TipsPage({ entries }) {
  if (!entries.length) return <div className="dash-empty"><div className="dash-empty-icon">💡</div><h3>No tips yet</h3><p>Log your app usage first — tips are personalized based on what you actually use.</p></div>;
  const tips = generateTips(entries);
  const highCount = tips.filter(t => t.impact === "High").length;
  const appsCount = new Set(entries.flatMap(e => e.apps.map(a => a.id))).size;
  return (
    <>
      <div className="ph"><div className="ph-title">Sustainability Tips</div><div className="ph-sub">Personalized based on your logged apps — {tips.length} tips, {highCount} high-impact</div></div>
      <div style={{ display:"grid", gridTemplateColumns:"repeat(3,1fr)", gap:14, marginBottom:20 }}>
        {[{icon:"💡",label:"Total Tips",val:tips.length},{icon:"🔴",label:"High Impact",val:highCount},{icon:"📱",label:"Apps Analyzed",val:appsCount}].map((s,i)=>(
          <div key={i} className="card" style={{ padding:20, display:"flex", justifyContent:"space-between", alignItems:"center" }}>
            <div><div style={{ fontSize:13, color:"var(--mu)", marginBottom:4 }}>{s.label}</div><div style={{ fontSize:28, fontWeight:900 }}>{s.val}</div></div>
            <div style={{ width:48, height:48, background:"var(--gbg)", borderRadius:12, display:"flex", alignItems:"center", justifyContent:"center", fontSize:22 }}>{s.icon}</div>
          </div>
        ))}
      </div>
      <div className="tips-grid">
        {tips.map((tip, i) => (
          <div key={i} className="tip-card">
            <div className="tip-head"><div className="tip-icon-box">{tip.icon}</div><div className="tip-title">{tip.title}</div></div>
            <div className="tip-desc">{tip.desc}</div>
            <div className="tip-foot"><span className={`impact-badge impact-${tip.impact}`}>● {tip.impact}</span><span className="tip-saving">💚 {tip.saving}</span></div>
          </div>
        ))}
      </div>
    </>
  );
}

// ─── HISTORY PAGE ────────────────────────────────────────────────────────────
function HistoryPage({ entries, onDelete }) {
  if (!entries.length) return <div className="dash-empty"><div className="dash-empty-icon">📋</div><h3>No history yet</h3><p>Your saved sessions will appear here.</p></div>;
  return (
    <>
      <div className="ph"><div className="ph-title">Session History</div><div className="ph-sub">{entries.length} session{entries.length!==1?"s":""} logged</div></div>
      <div className="card">
        <table className="hist-table">
          <thead><tr><th>#</th><th>Date & Time</th><th>Apps Used</th><th>Total Hours</th><th>CO₂</th><th></th></tr></thead>
          <tbody>{[...entries].reverse().map((e, i) => {
            const hrs = e.apps.reduce((s,a) => s+a.hours, 0);
            const cls = e.totalCO2g < 60 ? "co2-lo" : e.totalCO2g < 150 ? "co2-mid" : "co2-hi";
            return (
              <tr key={e.id}>
                <td style={{ color:"var(--mu)" }}>{entries.length-i}</td>
                <td><div style={{ fontWeight:700 }}>{e.date}</div><div style={{ fontSize:11, color:"var(--mu)" }}>{e.time}</div></td>
                <td><div className="hist-apps">{e.apps.map((a,j)=><span key={j} className="hist-chip">{a.icon} {a.name}</span>)}</div></td>
                <td style={{ fontWeight:700 }}>{hrs.toFixed(1)} hrs</td>
                <td><span className={cls}>{e.totalCO2g.toFixed(1)}g</span></td>
                <td><button onClick={() => onDelete(e.id)} style={{ background:"none", border:"none", color:"var(--li)", fontSize:16 }}>🗑️</button></td>
              </tr>
            );
          })}</tbody>
        </table>
      </div>
    </>
  );
}

// ─── PROFILE PAGE ────────────────────────────────────────────────────────────
function ProfilePage({ user, entries, prefs, dark, onSaveProfile, onSavePrefs, onToggleDark }) {
  const [name, setName]     = useState(user.name);
  const [location, setLoc]  = useState(prefs.location || "");
  const [oldPw, setOldPw]   = useState("");
  const [newPw, setNewPw]   = useState("");
  const [pwMsg, setPwMsg]   = useState("");
  const [saved, setSaved]   = useState(false);

  const totalCO2   = entries.reduce((s,e) => s+e.totalCO2g, 0);
  const totalHrs   = entries.reduce((s,e) => s+e.apps.reduce((ss,a)=>ss+a.hours,0), 0);
  const joinDate   = user.created_at ? new Date(user.created_at).toLocaleDateString("en-IN", { day:"2-digit", month:"short", year:"numeric" }) : "—";

  const [saveBusy, setSaveBusy] = useState(false);

  const saveProfile = async () => {
    if (!name.trim()) return;
    setSaveBusy(true);
    try {
      await Promise.all([
        onSaveProfile({ ...user, name: name.trim() }),
        onSavePrefs({ ...prefs, location }),
      ]);
      setSaved(true); setTimeout(() => setSaved(false), 2500);
    } catch(e) {
      // errors handled by parent handlers
    } finally {
      setSaveBusy(false);
    }
  };

  const [pwBusy, setPwBusy] = useState(false);

  const changePw = async () => {
    setPwMsg("");
    if (!oldPw || !newPw) { setPwMsg("Fill both fields."); return; }
    if (newPw.length < 6) { setPwMsg("New password must be 6+ characters."); return; }
    setPwBusy(true);
    try {
      await api("PUT", "/user/profile", { current_password: oldPw, new_password: newPw });
      setOldPw(""); setNewPw("");
      setPwMsg("✅ Password changed successfully!");
    } catch(e) {
      setPwMsg("❌ " + (e.message || "Failed to change password."));
    } finally {
      setPwBusy(false);
    }
  };

  const toggleNotif = () => {
    if (!prefs.notif) {
      requestNotifPermission(granted => {
        if (granted) { onSavePrefs({ ...prefs, notif: true }); }
        else { onSavePrefs({ ...prefs, notif: false }); alert("Please allow notifications in your browser settings to enable this feature."); }
      });
    } else {
      onSavePrefs({ ...prefs, notif: false });
    }
  };

  return (
    <>
      <div className="ph"><div className="ph-title">Profile & Settings</div><div className="ph-sub">Manage your account, preferences and notifications</div></div>
      <div className="profile-grid">
        <div>
          <div className="card card-inner" style={{ textAlign:"center", marginBottom:14 }}>
            <div className="pf-avatar">{user.name?.[0]?.toUpperCase()}</div>
            <div style={{ fontSize:19, fontWeight:900, marginBottom:3 }}>{user.name}</div>
            <div style={{ fontSize:12, color:"var(--mu)", marginBottom:8 }}>{user.email}</div>
            {prefs.location && <div style={{ fontSize:12, color:"var(--mu)", marginBottom:8 }}>📍 {prefs.location}</div>}
            <div style={{ fontSize:11, color:"var(--li)" }}>Member since {joinDate}</div>
          </div>
          <div className="card card-inner">
            <div className="ct" style={{ marginBottom:14 }}>Your Stats</div>
            {[
              { l:"Total CO₂ logged",    v:`${totalCO2.toFixed(1)}g` },
              { l:"Sessions logged",     v:entries.length },
              { l:"Total app hours",     v:`${totalHrs.toFixed(1)} hrs` },
              { l:"Avg CO₂ per session", v:entries.length ? `${(totalCO2/entries.length).toFixed(1)}g` : "—" },
            ].map((s,i)=>(
              <div key={i} className="pf-stat-row"><span style={{ color:"var(--mu)" }}>{s.l}</span><span className="pf-stat-val">{s.v}</span></div>
            ))}
          </div>
        </div>
        <div style={{ display:"flex", flexDirection:"column", gap:14 }}>
          <div className="card card-inner">
            <div className="ct">Edit Profile</div><div className="cs">Update your name and location</div>
            <div className="pf-field"><label>Full Name</label><input value={name} onChange={e => setName(e.target.value)} placeholder="Your name" /></div>
            <div className="pf-field"><label>Location (optional)</label><input value={location} onChange={e => setLoc(e.target.value)} placeholder="e.g. Mumbai, Maharashtra" /></div>
            <div className="pf-field"><label>Email</label><input value={user.email} disabled style={{ opacity:.6 }} /></div>
            <div style={{ display:"flex", alignItems:"center", gap:12 }}>
              <button className="pf-save" onClick={saveProfile} disabled={saveBusy}>{saveBusy ? "Saving…" : "Save Changes"}</button>
              {saved && <span style={{ fontSize:12, color:"var(--green)", fontWeight:700 }}>✅ Saved!</span>}
            </div>
          </div>
          <div className="card card-inner">
            <div className="ct">Change Password</div><div className="cs">Update your account password</div>
            <div className="pf-field"><label>Current Password</label><input type="password" value={oldPw} onChange={e => setOldPw(e.target.value)} placeholder="Enter current password" /></div>
            <div className="pf-field"><label>New Password</label><input type="password" value={newPw} onChange={e => setNewPw(e.target.value)} placeholder="Min 6 characters" /></div>
            {pwMsg && <div style={{ fontSize:12, fontWeight:700, color:pwMsg.startsWith("✅")?"var(--green)":"var(--red)", marginBottom:10 }}>{pwMsg}</div>}
            <button className="pf-save" onClick={changePw} disabled={pwBusy}>{pwBusy ? "Updating…" : "Update Password"}</button>
          </div>
          <div className="card card-inner">
            <div className="ct">Preferences</div><div className="cs">Customize your EcoTracker experience</div>
            <div className="toggle-row">
              <div><div className="tgl-title">🌙 Dark Mode</div><div className="tgl-sub">Switch to a dark green theme, saved to your profile</div></div>
              <button className={`toggle ${dark ? "on" : ""}`} onClick={onToggleDark} />
            </div>
            <div className="toggle-row">
              <div>
                <div className="tgl-title">🔔 Browser Notifications</div>
                <div className="tgl-sub">Daily 8pm reminder · 80% goal alert · Sunday weekly recap</div>
              </div>
              <button className={`toggle ${prefs.notif ? "on" : ""}`} onClick={toggleNotif} />
            </div>
          </div>
        </div>
      </div>
    </>
  );
}


// ─── LIVE TRACKER ────────────────────────────────────────────────────────────
const API_URL = "http://localhost:8765";

function LiveTracker({ onAutoSession }) {
  const [status, setStatus]   = useState("disconnected"); // disconnected | connecting | connected | error
  const [live, setLive]       = useState(null);
  const [lastSync, setLastSync] = useState(null);
  const [expanded, setExpanded] = useState(false);

  const connect = useCallback(() => {
    setStatus("connecting");
    fetch(`${API_URL}/live`)
      .then(r => r.json())
      .then(data => {
        setStatus("connected");
        setLive(data.live);
        setLastSync(new Date().toLocaleTimeString("en-IN", { hour:"2-digit", minute:"2-digit", second:"2-digit" }));
        // Auto-import any new sessions from Python tracker
        if (data.sessions && data.sessions.length > 0) {
          data.sessions.forEach(s => onAutoSession(s));
        }
      })
      .catch(() => setStatus("error"));
  }, [onAutoSession]);

  // Poll every 30 seconds when connected
  useEffect(() => {
    if (status !== "connected") return;
    const t = setInterval(() => {
      fetch(`${API_URL}/live`)
        .then(r => r.json())
        .then(data => {
          setLive(data.live);
          setLastSync(new Date().toLocaleTimeString("en-IN", { hour:"2-digit", minute:"2-digit", second:"2-digit" }));
          if (data.sessions && data.sessions.length > 0) {
            data.sessions.forEach(s => onAutoSession(s));
          }
        })
        .catch(() => setStatus("error"));
    }, 30000);
    return () => clearInterval(t);
  }, [status, onAutoSession]);

  const dot = status === "connected" ? "#22c55e" : status === "connecting" ? "#f97316" : status === "error" ? "#dc2626" : "#9ca3af";
  const label = status === "connected" ? "LIVE" : status === "connecting" ? "Connecting..." : status === "error" ? "Error — retry?" : "Not connected";

  return (
    <div style={{ margin:"0 10px 8px", background:"var(--gbg)", border:"1.5px solid var(--gmid)", borderRadius:10, overflow:"hidden" }}>
      <div style={{ display:"flex", alignItems:"center", gap:8, padding:"9px 12px", cursor:"pointer" }} onClick={() => setExpanded(e => !e)}>
        <div style={{ width:8, height:8, borderRadius:"50%", background:dot, flexShrink:0, boxShadow:status==="connected"?`0 0 6px ${dot}`:""}} />
        <span style={{ fontSize:12, fontWeight:800, color:"var(--txt)", flex:1 }}>🖥️ Laptop Tracker — {label}</span>
        <span style={{ fontSize:11, color:"var(--mu)" }}>{expanded ? "▲" : "▼"}</span>
      </div>
      {expanded && (
        <div style={{ padding:"0 12px 12px", borderTop:"1px solid var(--gmid)" }}>
          {status === "disconnected" || status === "error" ? (
            <div style={{ paddingTop:10 }}>
              <div style={{ fontSize:11, color:"var(--mu)", marginBottom:8, lineHeight:1.6 }}>
                Run <code style={{ background:"var(--bg)", padding:"1px 5px", borderRadius:4, fontSize:11 }}>python eco_tracker.py</code> on your laptop first, then connect.
              </div>
              <button onClick={connect} style={{ background:"var(--green)", color:"#fff", border:"none", borderRadius:7, padding:"7px 14px", fontWeight:800, fontSize:12 }}>
                {status === "error" ? "🔄 Retry Connection" : "🔌 Connect to Laptop"}
              </button>
            </div>
          ) : status === "connecting" ? (
            <div style={{ paddingTop:10, fontSize:12, color:"var(--mu)" }}>Connecting to localhost:8765...</div>
          ) : live ? (
            <div style={{ paddingTop:10 }}>
              <div style={{ display:"flex", justifyContent:"space-between", alignItems:"center", marginBottom:8 }}>
                <div style={{ fontSize:11, color:"var(--mu)" }}>Last sync: {lastSync}</div>
                <div style={{ fontSize:18, fontWeight:900, color:"var(--green)" }}>{live.totalCO2g.toFixed(1)}g CO₂</div>
              </div>
              {live.apps.length === 0 ? (
                <div style={{ fontSize:11, color:"var(--mu)", textAlign:"center", padding:"8px 0" }}>No apps detected right now</div>
              ) : (
                live.apps.map((a, i) => (
                  <div key={i} style={{ display:"flex", alignItems:"center", gap:8, padding:"5px 0", borderBottom:"1px solid var(--gmid)", fontSize:12 }}>
                    <span>{a.icon}</span>
                    <span style={{ flex:1, color:"var(--txt)", fontWeight:600 }}>{a.name}</span>
                    <span style={{ color:"var(--mu)" }}>{(a.hours * 60).toFixed(0)}min</span>
                    <span style={{ color:"var(--green)", fontWeight:700, fontFamily:"monospace" }}>{a.co2g.toFixed(1)}g</span>
                  </div>
                ))
              )}
              <div style={{ marginTop:8, fontSize:10, color:"var(--mu)" }}>
                ✅ Auto-saves a session every 30 minutes · Updates every 30s
              </div>
            </div>
          ) : null}
        </div>
      )}
    </div>
  );
}

// ─── ROOT APP ────────────────────────────────────────────────────────────────
export default function App() {
  const [user,    setUser]    = useState(null);
  const [page,    setPage]    = useState("log");
  const [entries, setEntries] = useState([]);
  const [goal,    setGoal]    = useState({ daily: DEFAULT_GOAL });
  const [prefs,   setPrefs]   = useState({ dark:false, notif:false, location:"" });
  const [toast,   setToast]   = useState(null);
  const [loading, setLoading] = useState(true);  // initial session restore

  const fire = useCallback(msg => { setToast(msg); setTimeout(() => setToast(null), 3000); }, []);
  const fireErr = useCallback(msg => { setToast("❌ " + msg); setTimeout(() => setToast(null), 4000); }, []);

  // ── Dynamic CSS (dark mode) ──────────────────────────────
  useEffect(() => {
    let el = document.getElementById("eco-css");
    if (!el) { el = document.createElement("style"); el.id = "eco-css"; document.head.appendChild(el); }
    el.textContent = buildCSS(prefs.dark);
  }, [prefs.dark]);

  // ── Restore session from saved token ────────────────────
  useEffect(() => {
    const token = TokenStore.get();
    if (!token) { setLoading(false); return; }
    api("GET", "/user/me")
      .then(data => {
        setUser(data.user);
        setPrefs(data.prefs);
        setGoal(data.goal);
        return api("GET", "/entries");
      })
      .then(data => setEntries(data.entries || []))
      .catch(() => { TokenStore.clear(); })
      .finally(() => setLoading(false));
  }, []);

  // ── Notification checker (every 60s) ────────────────────
  useEffect(() => {
    if (!user || !prefs.notif) return;
    checkNotifs(entries, goal, prefs);
    const t = setInterval(() => checkNotifs(entries, goal, prefs), 60000);
    return () => clearInterval(t);
  }, [user, entries, goal, prefs]);

  // ── After login: load all user data ─────────────────────
  const handleLogin = async (u) => {
    setUser(u);
    setPage("log");
    try {
      const [me, ents] = await Promise.all([
        api("GET", "/user/me"),
        api("GET", "/entries"),
      ]);
      setPrefs(me.prefs);
      setGoal(me.goal);
      setEntries(ents.entries || []);
    } catch(e) { fireErr("Could not load your data: " + e.message); }
  };

  // ── Logout ───────────────────────────────────────────────
  const handleLogout = async () => {
    try { await api("POST", "/auth/logout"); } catch(e) { /* ignore */ }
    TokenStore.clear();
    setUser(null); setEntries([]); setGoal({ daily: DEFAULT_GOAL });
    setPrefs({ dark:false, notif:false, location:"" });
  };

  // ── Log new entry ────────────────────────────────────────
  const handleSubmit = async (entry) => {
    // Optimistic update
    setEntries(prev => [...prev, entry]);
    fire(`✅ Logged ${entry.totalCO2g.toFixed(1)}g CO₂ from ${entry.apps.length} app${entry.apps.length!==1?"s":""}`);
    setTimeout(() => setPage("dashboard"), 800);
    try {
      const data = await api("POST", "/entries", entry);
      // Replace optimistic entry with server-assigned id
      setEntries(prev => prev.map(e => e.id === entry.id ? { ...e, id: data.entry.id } : e));
      // Check 80% goal alert
      checkNotifs([...entries, data.entry], goal, prefs);
    } catch(e) {
      // Rollback
      setEntries(prev => prev.filter(e => e.id !== entry.id));
      fireErr("Failed to save entry: " + e.message);
    }
  };

  // ── Delete entry ─────────────────────────────────────────
  const handleDelete = async (id) => {
    setEntries(prev => prev.filter(e => e.id !== id));  // optimistic
    fire("🗑️ Session deleted");
    try { await api("DELETE", `/entries/${id}`); }
    catch(e) {
      // Reload on failure to restore correct state
      const data = await api("GET", "/entries").catch(() => ({ entries: [] }));
      setEntries(data.entries || []);
      fireErr("Delete failed: " + e.message);
    }
  };

  // ── Save goal ────────────────────────────────────────────
  const handleSaveGoal = async (g) => {
    setGoal(g);  // optimistic
    fire(`🎯 Target set to ${g.daily}g CO₂/day`);
    try { await api("PUT", "/goal", g); }
    catch(e) { fireErr("Failed to save goal: " + e.message); }
  };

  // ── Save prefs ───────────────────────────────────────────
  const handleSavePrefs = async (p) => {
    setPrefs(p);  // optimistic
    try { await api("PUT", "/user/prefs", p); }
    catch(e) { fireErr("Failed to save preferences: " + e.message); }
  };

  const handleToggleDark = () => handleSavePrefs({ ...prefs, dark: !prefs.dark });

  // ── Save profile (name / location) ───────────────────────
  const handleSaveProfile = async (updatedUser) => {
    setUser(updatedUser);  // optimistic
    try {
      const body = { name: updatedUser.name };
      await api("PUT", "/user/profile", body);
      fire("✅ Profile updated");
    } catch(e) { fireErr("Failed to update profile: " + e.message); }
  };

  // ── Loading splash ───────────────────────────────────────
  if (loading) return (
    <>
      <style>{buildCSS(false)}</style>
      <div style={{ minHeight:"100vh", display:"flex", alignItems:"center", justifyContent:"center", background:"#f4faf6", flexDirection:"column", gap:16 }}>
        <div style={{ fontSize:48 }}>🌿</div>
        <div style={{ fontSize:16, fontWeight:800, color:"#16a34a" }}>EcoTracker</div>
        <div style={{ fontSize:13, color:"#6b7280" }}>Loading your data…</div>
      </div>
    </>
  );

  if (!user) return <><style>{buildCSS(false)}</style><Auth onLogin={handleLogin} /></>;

  return (
    <>
      <style>{buildCSS(prefs.dark)}</style>
      <div className="shell">
        <Sidebar page={page} setPage={setPage} user={user} onLogout={handleLogout} dark={prefs.dark} onToggleDark={handleToggleDark} />
        <main className="content">
          {page === "log"       && <><div className="ph"><div className="ph-title">Log Your App Usage</div><div className="ph-sub">Select apps → enter hours → save to calculate CO₂</div></div><LogPage onSubmit={handleSubmit} /></>}
          {page === "dashboard" && <Dashboard entries={entries} />}
          {page === "goals"     && <GoalsPage entries={entries} goal={goal} onSaveGoal={handleSaveGoal} />}
          {page === "reports"   && <ReportsPage entries={entries} goal={goal} />}
          {page === "yearly"    && <YearlySummary entries={entries} />}
          {page === "suggest"   && <SmartSuggestions entries={entries} />}
          {page === "tips"      && <TipsPage entries={entries} />}
          {page === "history"   && <HistoryPage entries={entries} onDelete={handleDelete} />}
          {page === "profile"   && <ProfilePage user={user} entries={entries} prefs={prefs} dark={prefs.dark} onSaveProfile={handleSaveProfile} onSavePrefs={handleSavePrefs} onToggleDark={handleToggleDark} />}
        </main>
      </div>
      {toast && <div className="toast">{toast}</div>}
    </>
  );
}
