'use client';
import { useState, useEffect, useCallback } from 'react';
import LadiesAdmin from './LadiesAdmin';
import StatsAdmin from './StatsAdmin';
import SchoolsAdmin from './SchoolsAdmin';
import TodoAdmin from './TodoAdmin';
import Dashboard, { LinksCard } from './Dashboard';
import MoneyAdmin from './MoneyAdmin';
import KidsAdmin from './KidsAdmin';
import GroupPhoto from './GroupPhoto';
import LoyaltyCard from './LoyaltyCard';
import GamePacks from './GamePacks';
import { LoginCard, SetPasswordCard, UserBar, TeamAdmin, tabsForRole } from './StaffAuth';
import Icon from './Icons';
import { buildTeams, friendPairs } from '@/lib/teams';

const LOGO = '/logo.png';
// Colours follow the club colour code in src/lib/colors.js (social green, women pink, kids turquoise, money gold, schools blue, admin grey)
// Admin areas: big buttons on Home and in the bottom bar. Social games has its own page of sections.
const SOCIAL = [
  {key:'night',   label:'Tonight',          icon:'tonight',  color:'#2f9e5f', sub:'Payments, attendance, ratings'},
  {key:'setup',   label:'Sessions',         icon:'sessions', color:'#2f9e5f', sub:'Publish and edit games'},
  {key:'teams',   label:'Teams',            icon:'users',    color:'#2f9e5f', sub:'Balance and share teams'},
  {key:'players', label:'Players & levels', icon:'star',     color:'#2f9e5f', sub:'Ratings, attack, receive, setters'},
  {key:'sstats',  label:'Game stats',       icon:'chart',    color:'#2f9e5f', sub:'Take stats, see every player\'s numbers'},
  {key:'packs',   label:'Game packs',       icon:'wallet',   color:'#2f9e5f', sub:'Prepaid 5 and 10 game packs'},
  {key:'history', label:'History',          icon:'history',  color:'#2f9e5f', sub:'Past games and no-shows'},
];
const SOCIAL_KEYS = SOCIAL.map(x=>x.key);
const AREAS = [
  {key:'todo',   label:'To do',        short:'To do',  icon:'check',  color:'#8e8e93', sub:'This week\'s jobs. Pick one and tick it off'},
  {key:'social', label:'Social games', short:'Social', icon:'ball',   color:'#2f9e5f', sub:'Tonight, sessions, teams, players'},
  {key:'ladies', label:'Ladies',       short:'Ladies', icon:'users',  color:'#d6408f', sub:'Attendance and packages'},
  {key:'kids',   label:'Kids',         short:'Kids',   icon:'youth',  color:'#12cdbd', sub:'BISAD groups, attendance, parents'},
  {key:'money',  label:'Money',        short:'Money',  icon:'wallet', color:'#c9a227', sub:'Income, costs and profit'},
  {key:'schools',label:'Schools',      short:'Schools',icon:'phone',  color:'#3d5afe', sub:'Calling list for school outreach'},
  {key:'media',  label:'Social media', short:'Social media', icon:'image', color:'#3d5afe', sub:'Campaigns, accounts and marketing agents'},
];
const TITLES = {social:'Social games', setup:'Sessions', night:'Tonight', teams:'Teams', players:'Players & levels', history:'History', sstats:'Game stats', packs:'Game packs', ladies:'Ladies training', kids:'Kids', money:'Money', schools:'School calls', todo:'To do', team:'Logins'};

const WA_GROUP    = 'https://chat.whatsapp.com/GD7I8r3fnTNLAEN6s6q2b7';
// Club business account (social games are paid by bank transfer or Aani, 24 hours ahead; no cash unless Keri agrees)
const AANI_QR     = '/aani-qr.png';
const BANK_NAME   = 'Wio Bank';
const BANK_HOLDER = 'KERI ZELLER SPORTS CLUBS AND FACILITIES MANAGEMENT AND OPERATION - L.L.C - S.P.C';
const BANK_IBAN   = 'AE77 0860 0000 0908 4715 850';
const BANK_SWIFT  = 'WIOBAEADXXX';
const TEAM_COLORS = ['Blue','Black','White','Green','Yellow','Red'];
const LEVEL_MAP   = {'1':'Pro','2':'Advanced','3':'Upper Intermediate','4':'Intermediate','5':'Lower Intermediate','6':'Beginner'};

function genId() { return Date.now().toString(36) + Math.random().toString(36).slice(2,6); }

function fmtLong(d) {
  if (!d) return '';
  return new Date(d+'T00:00:00').toLocaleDateString('en-GB',{weekday:'long',day:'numeric',month:'long',year:'numeric'});
}

function within10h(sess) {
  if (!sess?.date || !sess?.time) return false;
  try {
    const [timePart, meridiem] = sess.time.split('–')[0].trim().split(' ');
    let [h, m] = timePart.split(':').map(Number);
    if (meridiem === 'PM' && h !== 12) h += 12;
    if (meridiem === 'AM' && h === 12) h = 0;
    const [yr, mo, dy] = sess.date.split('-').map(Number);
    const diff = new Date(yr, mo-1, dy, h, m||0) - Date.now();
    return diff >= 0 && diff <= 10*3600*1000;
  } catch { return false; }
}

function within24h(sess) {
  if (!sess?.date || !sess?.time) return false;
  try {
    const [timePart, meridiem] = sess.time.split('–')[0].trim().split(' ');
    let [h, m] = timePart.split(':').map(Number);
    if (meridiem === 'PM' && h !== 12) h += 12;
    if (meridiem === 'AM' && h === 12) h = 0;
    const [yr, mo, dy] = sess.date.split('-').map(Number);
    const diff = new Date(yr, mo-1, dy, h, m||0) - Date.now();
    return diff >= 0 && diff <= 24*3600*1000;
  } catch { return false; }
}

const DEF = {
  id:'', title:'Volleyball Social Games', date:'', time:'8:00 PM – 10:00 PM',
  location:'ICS Khalidiya', mapUrl:'', hosts:'Keri', maxGames:18, maxTraining:0,
  notes:'', offerTraining:false, offerBoth:false, prices:{games:35,training:0,both:0},
};

const TEAM_COLOR_HEX = {
  Blue:'#3b82f6', Black:'#1e293b', White:'#8e8e93',
  Green:'#22c55e', Yellow:'#eab308', Red:'#e5383b',
};

const CSS = `
*{box-sizing:border-box;margin:0;padding:0;-webkit-tap-highlight-color:transparent;}
:root{--navy:#0d1b5e;--navy-2:#1b2d7a;--aqua:#12cdbd;--ink:#1c1c1e;--ink-2:#3a3a3c;--sub:#6e6e73;--faint:#aeaeb2;--sep:#e5e5ea;--bg:#f2f2f7;--card:#fff;--fill:rgba(118,118,128,.12);--green:#1f9d55;--green-bg:#e8f7ee;--red:#e5383b;--red-bg:#fdecec;--amber:#b86e00;--amber-bg:#fff4e0;--tint:#eef0f8;}
body,html{font-family:-apple-system,BlinkMacSystemFont,"SF Pro Text","Inter",system-ui,"Segoe UI",Roboto,sans-serif;background:var(--bg);color:var(--ink);min-height:100vh;-webkit-font-smoothing:antialiased;letter-spacing:-.01em;}
input,select,textarea,button{font-family:inherit;letter-spacing:inherit;}
button{cursor:pointer;}
a{text-decoration:none;color:inherit;}

/* Top bar */
.top{position:sticky;top:0;z-index:60;background:rgba(242,242,247,.82);-webkit-backdrop-filter:saturate(180%) blur(20px);backdrop-filter:saturate(180%) blur(20px);border-bottom:.5px solid rgba(60,60,67,.18);}
.top-in{max-width:520px;margin:0 auto;height:56px;padding:0 16px;display:flex;align-items:center;justify-content:space-between;gap:12px;}
.brand{display:flex;align-items:center;gap:10px;font-weight:700;font-size:17px;color:var(--navy);}
.brand img{height:30px;width:auto;display:block;}
.top-link{display:inline-flex;align-items:center;gap:6px;height:36px;padding:0 14px;border-radius:18px;border:none;background:var(--fill);color:var(--navy);font-size:15px;font-weight:600;}
.top-link:active{opacity:.6;}

/* Large title */
.ltitle{font-size:32px;font-weight:700;letter-spacing:-.025em;color:var(--ink);line-height:1.1;}
.lsub{font-size:15px;color:var(--sub);margin-top:4px;}
.lhead{padding:18px 20px 6px;}

/* Bottom tab bar */
.tabbar{position:fixed;left:0;right:0;bottom:0;z-index:60;background:rgba(249,249,251,.9);-webkit-backdrop-filter:saturate(180%) blur(20px);backdrop-filter:saturate(180%) blur(20px);border-top:.5px solid rgba(60,60,67,.2);padding-bottom:env(safe-area-inset-bottom);}
.tabbar-in{max-width:520px;margin:0 auto;display:flex;}
.tab{flex:1;display:flex;flex-direction:column;align-items:center;gap:3px;padding:8px 2px 7px;border:none;background:none;color:#8e8e93;font-size:10.5px;font-weight:600;letter-spacing:0;}
.tab.on{color:var(--navy);}
.tab:active{opacity:.6;}
.has-tabbar{padding-bottom:96px;}

/* Grouped list (iOS settings style) */
.glist{background:var(--card);border-radius:14px;overflow:hidden;margin-bottom:16px;}
.grow{display:flex;align-items:center;gap:12px;min-height:52px;padding:12px 16px;border:none;background:none;width:100%;text-align:left;font-size:17px;color:var(--ink);position:relative;}
.grow+.grow::before{content:"";position:absolute;top:0;left:52px;right:0;border-top:.5px solid var(--sep);}
.grow .gi{width:30px;height:30px;border-radius:8px;background:var(--navy);color:#fff;display:flex;align-items:center;justify-content:center;}
.grow .gt{flex:1;}
.grow .gc{color:#c7c7cc;}
.grow:active{background:#e5e5ea;}

/* Admin home dashboard */
.dash{display:grid;grid-template-columns:1fr 1fr;gap:12px;}
.dtile{display:flex;flex-direction:column;align-items:flex-start;gap:4px;min-height:148px;padding:16px;border:none;border-radius:20px;background:#fff;text-align:left;color:var(--ink);transition:transform .12s,box-shadow .15s;}
.dtile:hover{box-shadow:0 8px 24px rgba(13,27,94,.08);}
.dtile:active{transform:scale(.97);}
.dico{width:48px;height:48px;border-radius:14px;color:#fff;display:flex;align-items:center;justify-content:center;margin-bottom:auto;}
.dlabel{font-size:19px;font-weight:700;letter-spacing:-.015em;margin-top:14px;}
.dsub{font-size:14px;color:var(--sub);line-height:1.3;}

/* Layout */
.page{max-width:520px;margin:0 auto;}
.pad{padding:12px 16px 20px;}

/* Inputs */
.inp{width:100%;background:#fff;border:1px solid #d1d1d6;border-radius:12px;color:var(--ink);font-size:17px;min-height:50px;padding:12px 14px;outline:none;transition:border-color .15s,box-shadow .15s;-webkit-appearance:none;appearance:none;}
select.inp{background-image:url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='12' height='8' viewBox='0 0 12 8'%3E%3Cpath d='M1 1.5l5 5 5-5' fill='none' stroke='%238e8e93' stroke-width='1.8' stroke-linecap='round' stroke-linejoin='round'/%3E%3C/svg%3E");background-repeat:no-repeat;background-position:right 14px center;padding-right:36px;}
.inp:focus{border-color:var(--navy);box-shadow:0 0 0 4px rgba(13,27,94,.12);}
.inp::placeholder{color:var(--faint);}
select.inp option{color:var(--ink);}
textarea.inp{resize:vertical;min-height:84px;}
.fl{margin-bottom:16px;}
.fl label,.lbl{display:block;font-size:13px;font-weight:600;color:var(--sub);margin:0 0 7px 4px;}
.row2{display:flex;gap:12px;}.row2 .fl{flex:1;min-width:0;}
.row3{display:flex;gap:10px;}.row3 .fl{flex:1;min-width:0;}

/* Buttons */
.btn-primary{width:100%;display:flex;align-items:center;justify-content:center;gap:8px;min-height:54px;background:var(--navy);color:#fff;border:none;border-radius:14px;font-size:17px;font-weight:600;padding:14px 18px;transition:transform .1s,opacity .15s,background .15s;}
.btn-primary:hover{background:var(--navy-2);}
.btn-primary:active{transform:scale(.985);opacity:.9;}
.btn-primary:disabled{opacity:.45;cursor:not-allowed;}
.btn-teal{background:var(--navy);color:#fff;}
.btn-teal:hover{background:var(--navy-2);}
.btn-outline{display:inline-flex;align-items:center;justify-content:center;gap:6px;min-height:44px;background:var(--tint);border:none;color:var(--navy);border-radius:12px;padding:10px 18px;font-size:15px;font-weight:600;transition:background .15s,opacity .15s;}
.btn-outline:hover{background:#e3e6f3;}
.btn-outline:active{opacity:.6;}
.btn-danger{display:inline-flex;align-items:center;justify-content:center;gap:6px;min-height:44px;background:var(--red-bg);border:none;color:var(--red);border-radius:12px;padding:10px 18px;font-size:15px;font-weight:600;transition:opacity .15s;}
.btn-danger:active{opacity:.6;}
.btn-ghost{display:inline-flex;align-items:center;gap:6px;background:none;border:none;color:var(--navy);font-size:15px;font-weight:600;padding:10px 0;min-height:44px;}
.btn-ghost:active{opacity:.5;}

/* Cards */
.card{background:var(--card);border-radius:16px;padding:16px;margin-bottom:12px;}
.card-navy{background:var(--navy);color:#fff;}
.card-teal{background:#e7f8f6;}

/* Section header (iOS grouped style) */
.sec{font-size:13px;font-weight:500;letter-spacing:.02em;text-transform:uppercase;color:var(--sub);margin:24px 4px 8px;}
.sec-line{border:none;padding-top:0;}

/* Toggles */
.tog-row{display:flex;gap:10px;margin-bottom:12px;}
.tog{flex:1;display:flex;align-items:center;gap:10px;background:#fff;border-radius:12px;min-height:50px;padding:12px 14px;border:1px solid #d1d1d6;transition:all .15s;cursor:pointer;}
.tog.on{border-color:var(--navy);background:var(--tint);}
.tog span{font-size:15px;font-weight:500;color:var(--ink);}
.tog input{width:20px;height:20px;}

/* Status pills */
.pill-green,.pill-red,.pill-amber,.pill-blue,.pill-teal{display:inline-flex;align-items:center;gap:4px;border-radius:8px;font-size:12px;font-weight:600;padding:4px 9px;border:none;}
.pill-green{background:var(--green-bg);color:var(--green);}
.pill-red{background:var(--red-bg);color:var(--red);}
.pill-amber{background:var(--amber-bg);color:var(--amber);}
.pill-blue{background:var(--tint);color:var(--navy);}
.pill-teal{background:var(--tint);color:var(--navy);}
.pill-navy{display:inline-block;background:var(--navy);color:#fff;border-radius:10px;font-size:15px;font-weight:600;padding:8px 16px;margin-top:14px;}

/* Alerts */
.alert-err,.alert-warn,.alert-info{display:flex;gap:10px;align-items:flex-start;border-radius:12px;padding:12px 14px;font-size:15px;line-height:1.4;border:none;}
.alert-err{background:var(--red-bg);color:#b3261e;margin-top:12px;}
.alert-warn{background:var(--amber-bg);color:#7a4a00;margin-bottom:14px;}
.alert-info{background:#fff;color:var(--ink-2);}

/* Session header */
.banner{background:var(--navy);padding:20px 20px 22px;position:relative;overflow:hidden;color:#fff;}
.banner-glow{position:absolute;width:260px;height:260px;background:var(--aqua);border-radius:50%;opacity:.12;top:-120px;right:-90px;pointer-events:none;}
.banner-tag{font-size:13px;color:rgba(255,255,255,.6);font-weight:500;margin-bottom:4px;}
.banner-title{font-size:28px;font-weight:700;letter-spacing:-.02em;color:#fff;line-height:1.15;margin-bottom:14px;}
.banner-row{font-size:15px;color:rgba(255,255,255,.85);display:flex;align-items:center;gap:10px;margin-bottom:7px;}
.banner-row svg{opacity:.7;}
.banner-row a{color:#7ff0e6;text-decoration:underline;text-underline-offset:3px;}

/* Spots */
.spots-bar{display:flex;background:#fff;margin:12px 16px 0;border-radius:16px;overflow:hidden;}
.spot{flex:1;padding:14px 6px;text-align:center;position:relative;}
.spot+.spot::before{content:"";position:absolute;left:0;top:14px;bottom:14px;border-left:.5px solid var(--sep);}
.spot-n{font-size:28px;font-weight:700;line-height:1;letter-spacing:-.02em;}
.spot-l{font-size:13px;color:var(--sub);margin-top:5px;font-weight:500;}

/* Price row */
.price-bar{display:flex;background:#fff;margin:8px 16px 0;border-radius:16px;overflow:hidden;}
.pc{flex:1;padding:12px 4px;text-align:center;position:relative;}
.pc+.pc::before{content:"";position:absolute;left:0;top:12px;bottom:12px;border-left:.5px solid var(--sep);}
.pa{font-size:17px;font-weight:700;color:var(--navy);}
.pl{font-size:13px;color:var(--sub);margin-top:2px;font-weight:500;}

/* Choice buttons */
.tbtn{width:100%;background:#fff;border:1.5px solid transparent;border-radius:14px;min-height:64px;padding:14px 16px;text-align:left;display:flex;justify-content:space-between;align-items:center;gap:12px;margin-bottom:10px;transition:all .15s;}
.tbtn:hover:not([disabled]){border-color:#c7c7cc;}
.tbtn.sel{border-color:var(--navy);background:var(--tint);}
.tbtn[disabled]{opacity:.4;cursor:not-allowed;}
.tbtn.wait.sel{background:var(--red-bg);border-color:var(--red);}
.tbtn-l{font-size:17px;font-weight:600;color:var(--ink);}
.tbtn-sub{font-size:13px;color:var(--sub);margin-top:3px;}
.tbtn-price{font-size:17px;font-weight:700;color:var(--navy);white-space:nowrap;}
.tbtn-price.red{color:var(--red);}
.tbtn-psub{font-size:12px;color:var(--sub);margin-top:2px;text-align:right;}

/* Suggestions */
.sugg-wrap{position:relative;margin-bottom:0;}
.suggs{position:absolute;top:calc(100% + 6px);left:0;right:0;background:#fff;border-radius:14px;z-index:100;overflow:hidden;box-shadow:0 10px 30px rgba(0,0,0,.14),0 0 0 .5px rgba(0,0,0,.08);}
.sugg{padding:14px 16px;font-size:17px;color:var(--ink);border-bottom:.5px solid var(--sep);}
.sugg:last-child{border-bottom:none;}
.sugg:hover,.sugg:active{background:#f2f2f7;cursor:pointer;}

/* Success */
.succ{margin:16px;background:#fff;border-radius:20px;padding:30px 22px;text-align:center;}
.succ-icon{width:64px;height:64px;border-radius:50%;margin:0 auto 14px;display:flex;align-items:center;justify-content:center;background:var(--green-bg);color:var(--green);}
.succ-h{font-size:26px;font-weight:700;color:var(--ink);margin-bottom:8px;letter-spacing:-.02em;}
.succ-sub{font-size:16px;color:var(--sub);line-height:1.5;}

/* Payment box */
.pay-box{margin:0 16px 16px;background:#fff;border-radius:16px;padding:18px;}
.pay-title{font-size:20px;font-weight:700;color:var(--ink);margin-bottom:14px;letter-spacing:-.01em;}
.pay-m{padding-bottom:14px;margin-bottom:14px;border-bottom:.5px solid var(--sep);}
.pay-m:last-child{padding-bottom:0;margin-bottom:0;border-bottom:none;}
.pay-mname{font-size:15px;font-weight:600;color:var(--ink);margin-bottom:4px;}
.pay-detail{font-size:15px;color:var(--sub);line-height:1.7;word-break:break-word;}
.pay-detail strong{color:var(--ink);font-weight:600;}

/* Policy box */
.policy{margin:0 16px 16px;background:transparent;padding:4px 4px 0;font-size:13px;color:var(--sub);line-height:1.55;}
.policy strong{color:var(--ink-2);display:block;margin-bottom:4px;font-size:13px;font-weight:600;}

/* Who list */
.who{padding:0 16px 16px;}
.who-hdr{font-size:13px;font-weight:500;letter-spacing:.02em;text-transform:uppercase;color:var(--sub);margin:24px 4px 10px;}
.who-lbl{font-size:13px;font-weight:600;color:var(--sub);margin:0 4px 8px;}
.chips{display:flex;flex-wrap:wrap;gap:8px;margin-bottom:14px;}
.chip{background:#fff;border-radius:18px;min-height:36px;padding:7px 12px;font-size:15px;color:var(--ink);display:flex;align-items:center;gap:7px;}
.chip-n{font-size:13px;color:var(--faint);font-weight:600;}
.chip-del{background:none;border:none;color:#c7c7cc;display:flex;align-items:center;padding:2px;margin:-2px -4px -2px 0;}
.chip-del:hover{color:var(--red);}
.chip-wait{background:var(--red-bg);}

/* WhatsApp */
.wa{display:flex;align-items:center;gap:14px;margin:0 16px 16px;background:#fff;border-radius:16px;padding:14px 16px;min-height:64px;transition:opacity .15s;}
.wa:active{opacity:.6;}
.wa-ico{width:40px;height:40px;border-radius:10px;background:#25D366;color:#fff;display:flex;align-items:center;justify-content:center;flex-shrink:0;}
.wa-txt{flex:1;font-size:14px;color:var(--sub);}
.wa-txt strong{color:var(--ink);display:block;margin-bottom:1px;font-size:16px;font-weight:600;}
.wa-arr{color:#c7c7cc;display:flex;}

/* Session picker */
.pick{background:#fff;border-radius:18px;padding:18px;margin-bottom:12px;transition:transform .12s,box-shadow .15s;cursor:pointer;}
.pick:hover{box-shadow:0 6px 20px rgba(13,27,94,.08);}
.pick:active{transform:scale(.99);}
.pick-head{display:flex;justify-content:space-between;align-items:flex-start;gap:10px;margin-bottom:10px;}
.pick-title{font-size:20px;font-weight:700;color:var(--ink);flex:1;letter-spacing:-.015em;line-height:1.2;}
.pick-price{font-size:15px;font-weight:700;color:var(--navy);white-space:nowrap;background:var(--tint);padding:5px 10px;border-radius:9px;}
.pick-meta{font-size:15px;color:var(--sub);margin-top:6px;display:flex;align-items:center;gap:9px;}
.pick-meta svg{color:var(--faint);}
.pick-spots{display:flex;gap:10px;margin-top:14px;}
.psn{flex:1;background:var(--bg);border-radius:12px;padding:10px;text-align:center;}
.psn-n{font-size:24px;font-weight:700;letter-spacing:-.02em;}
.psn-l{font-size:13px;color:var(--sub);font-weight:500;}

/* Back button */
.back-btn{display:inline-flex;align-items:center;gap:4px;background:none;border:none;color:var(--navy);font-size:17px;font-weight:500;padding:8px 0;margin-bottom:8px;min-height:44px;}
.back-btn:active{opacity:.5;}

/* Admin tabs (legacy, hidden) */
.atabs{display:none;}

/* Game night / history rows */
.gn-row{background:#fff;border-radius:14px;margin-bottom:10px;overflow:hidden;}
.gn-top{display:flex;align-items:center;gap:10px;padding:14px 14px;min-height:64px;}
.gn-info{flex:1;min-width:0;}
.gn-name{font-size:17px;font-weight:600;color:var(--ink);white-space:nowrap;overflow:hidden;text-overflow:ellipsis;}
.gn-sub{font-size:13px;color:var(--sub);margin-top:2px;}
.tog-btn{display:inline-flex;align-items:center;justify-content:center;gap:4px;min-width:76px;height:38px;font-size:14px;font-weight:600;padding:0 12px;border-radius:19px;border:none;white-space:nowrap;transition:all .15s;flex-shrink:0;}
.tog-btn:active{transform:scale(.96);}
.tog-btn.yes{color:var(--green);background:var(--green-bg);}
.tog-btn.no{color:var(--red);background:var(--red-bg);}
.tog-btn.cash{color:var(--amber);background:var(--amber-bg);}
.gn-expand{padding:14px;border-top:.5px solid var(--sep);background:#fafafc;}
.rate-row{display:flex;align-items:center;gap:8px;margin-bottom:12px;flex-wrap:wrap;}
.rate-row:last-child{margin-bottom:0;}
.rate-lbl{font-size:13px;font-weight:600;color:var(--sub);width:60px;flex-shrink:0;}
.rbtns{display:flex;gap:6px;flex-wrap:wrap;}
.rb{width:40px;height:40px;border-radius:10px;border:none;background:var(--fill);color:var(--ink-2);font-size:15px;font-weight:600;display:flex;align-items:center;justify-content:center;transition:all .15s;cursor:pointer;}
.rb.on{background:var(--navy);color:#fff;}
.rb.setter-on{background:#f4c21b;color:#2a2000;}
.rb-wide{width:auto;padding:0 14px;}

/* Teams */
.team-card{background:#fff;border-radius:16px;padding:14px;margin-bottom:12px;}
.team-hdr{display:flex;justify-content:space-between;align-items:center;margin-bottom:10px;padding-bottom:10px;border-bottom:.5px solid var(--sep);}
.team-nm{font-size:17px;font-weight:700;}
.tstat{font-size:13px;color:var(--sub);background:var(--bg);padding:4px 10px;border-radius:8px;font-weight:500;}
.tp{display:flex;align-items:center;gap:10px;min-height:46px;padding:8px 12px;background:var(--bg);border-radius:10px;margin-bottom:6px;cursor:grab;transition:all .15s;}
.tp:active{cursor:grabbing;opacity:.7;}
.tp-name{font-size:15px;font-weight:500;color:var(--ink);flex:1;}
.tp-r{font-size:12px;font-weight:700;width:26px;height:26px;border-radius:7px;background:var(--navy);display:flex;align-items:center;justify-content:center;color:#fff;flex-shrink:0;}
.tp-tag{font-size:11px;font-weight:600;padding:3px 7px;border-radius:6px;flex-shrink:0;}
.tp-setter{color:#7a5a00;background:#fdf0c4;}
.tp-friend{color:#5b3cc4;background:#ece7fd;}
.drop{min-height:46px;border:1.5px dashed #c7c7cc;border-radius:10px;display:flex;align-items:center;justify-content:center;font-size:13px;color:var(--faint);margin-top:6px;transition:all .15s;}
.drop.over{border-color:var(--navy);background:var(--tint);color:var(--navy);}
.pool{background:#fff;border-radius:16px;padding:14px;margin-bottom:12px;}
.pool-hdr{font-size:13px;font-weight:600;color:var(--sub);margin-bottom:10px;}
.n-sel{display:flex;gap:4px;margin-bottom:16px;background:var(--fill);padding:3px;border-radius:12px;}
.n-btn{flex:1;min-height:40px;border-radius:9px;border:none;background:none;color:var(--ink-2);font-weight:600;font-size:15px;transition:all .15s;}
.n-btn.on{background:#fff;color:var(--ink);box-shadow:0 1px 3px rgba(0,0,0,.12),0 0 0 .5px rgba(0,0,0,.04);}

/* History */
.hist-row{background:#fff;border-radius:14px;padding:14px 16px;margin-bottom:10px;transition:opacity .15s;cursor:pointer;}
.hist-row:active{opacity:.6;}
.hist-date{font-size:17px;font-weight:600;color:var(--ink);}
.hist-pills{display:flex;gap:6px;margin-top:8px;flex-wrap:wrap;}
.hpill{font-size:13px;color:var(--sub);background:var(--bg);padding:4px 10px;border-radius:8px;font-weight:500;}

/* Total bar */
.total-bar{padding:16px;background:var(--navy);border-radius:16px;display:flex;justify-content:space-between;align-items:center;margin-top:16px;}

/* Copy button */
.copy-btn{display:inline-flex;align-items:center;justify-content:center;gap:6px;min-height:44px;background:var(--tint);border:none;color:var(--navy);font-size:15px;font-weight:600;padding:10px 16px;border-radius:12px;transition:opacity .15s;}
.copy-btn:active{opacity:.6;}

/* Empty */
.empty{text-align:center;padding:60px 24px 30px;color:var(--sub);}
.empty-icon{width:64px;height:64px;border-radius:18px;margin:0 auto 16px;background:#fff;color:var(--navy);display:flex;align-items:center;justify-content:center;}
.empty-title{font-size:20px;font-weight:700;color:var(--ink);margin-bottom:6px;}
.empty-sub{font-size:15px;line-height:1.5;}

/* Login */
.lock{max-width:400px;margin:40px auto;padding:0 20px;text-align:center;}
.lock-card{background:#fff;border-radius:22px;padding:30px 22px 24px;}
.lock-logo{height:52px;width:auto;margin:0 auto 18px;display:block;}
.lock-title{font-size:26px;font-weight:700;color:var(--ink);margin-bottom:6px;letter-spacing:-.02em;}
.lock-sub{font-size:15px;color:var(--sub);margin-bottom:22px;}
.lock .inp{margin-bottom:10px;}

/* Signed-in bar */
.ubar{max-width:520px;margin:0 auto;padding:0 20px 4px;display:flex;align-items:center;gap:8px;font-size:14px;color:var(--sub);}
`;

export default function App() {
  const [view, setView]   = useState('signup');
  const [av, setAv]       = useState('home');
  const [sessions, setSessions] = useState([]);
  const [players, setPlayers]   = useState([]);
  const [selId, setSelId] = useState(null);
  const [signups, setSignups] = useState([]);
  const [counts, setCounts]   = useState({});

  // Sign up
  const [form, setForm]         = useState({name:'',type:'',friend:''});
  const [tmNote, setTmNote]     = useState('');   // after auto-balance: how many friend requests were kept
  const [showFriend, setShowFriend] = useState(false);
  const [showSuggs, setShowSuggs]   = useState(false);
  const [submitted, setSubmitted]   = useState(false);
  const [strikes, setStrikes]       = useState(0);
  const [payFirst, setPayFirst]     = useState(false);   // missed a game recently: on the waitlist until they pay by bank transfer
  const [gnNoShows, setGnNoShows]   = useState({});      // staff: recent no-shows by name for the game being run
  const [formErr, setFormErr]       = useState('');
  const [loading, setLoading]       = useState(false);

  // Admin
  const [me, setMe]           = useState(undefined); // undefined = checking, null = logged out
  useEffect(()=>{ fetch('/api/auth').then(r=>r.json()).then(d=>setMe(d.me||null)).catch(()=>setMe(null)); },[]);
  const tabsFor = tabsForRole(me?.role);
  const hasArea = k => k==='social' ? SOCIAL_KEYS.some(x=>tabsFor.includes(x)) : tabsFor.includes(k);
  const areaOf = k => (SOCIAL_KEYS.includes(k)||k==='game') ? 'social' : k;
  const [plSearch, setPlSearch] = useState('');
  const [plOpen, setPlOpen] = useState(null);
  const [gtab, setGtab] = useState('players');   // inside one game: players | teams | details
  const [game, setGame] = useState(null);
  const openGame = s => { setGame(s); setGtab('players'); setGnSess(s); setTmForcePool(false); setTmSess(s); setAv('game'); window.scrollTo(0,0); };
  useEffect(()=>{ if(me&&!me.mustChange&&tabsFor.length&&!tabsFor.includes(av)&&!['home','social','game'].includes(av)) setAv('home'); },[me]);
  const [draft, setDraft]     = useState({...DEF, id:genId()});
  const [editId, setEditId]   = useState(null);
  const [saving, setSaving]   = useState(false);

  // Game night
  const [gnSess, setGnSess]   = useState(null);
  const [gnList, setGnList]   = useState([]);
  const [gnFriends, setGnFriends] = useState([]);
  const [gnExp, setGnExp]     = useState(null);
  const [gnBusy, setGnBusy]   = useState({});

  // Teams
  const [tmSess, setTmSess]   = useState(null);
  const [tmPool, setTmPool]   = useState([]);
  const [tmTeams, setTmTeams] = useState([]);
  const [tmCount, setTmCount] = useState(3);
  const [tmDrag, setTmDrag]   = useState(null);
  const [tmOver, setTmOver]   = useState(null);
  const [tmSaved, setTmSaved] = useState(false);
  const [tmForcePool, setTmForcePool] = useState(false); // when true, skip saved teams and show live pool
  const [tmFriends, setTmFriends] = useState([]);

  // History
  const [histGroups, setHistGroups] = useState([]);
  const [histSel, setHistSel]       = useState(null);
  const [histRows, setHistRows]     = useState([]);
  const [histF, setHistF]           = useState({name:'',paid:'',attended:'',from:'',to:''});
  const [histLoading, setHistLoading] = useState(false);
  const [histSearched, setHistSearched] = useState(false);

  const sess = selId ? sessions.find(s=>s.id===selId)||null : null;
  const goSection = k => { if(k==='media'){ window.location.href='/manage#marketing'; return; } setAv(k); if(k==='history'&&!histSearched) loadHist(); window.scrollTo(0,0); };

  // ── Load ─────────────────────────────────────────────────────
  const loadAll = useCallback(() => {
    fetch('/api/signup').then(r=>r.json()).then(d=>{
      setPlayers(d.players||[]);
      const loaded = d.sessions||[];
      setSessions(loaded);
      Promise.all(loaded.map(s=>
        s.date
          ? fetch(`/api/session?date=${encodeURIComponent(s.date)}`).then(r=>r.json())
              .then(data=>({id:s.id, count:(data.signups||[]).filter(p=>p.type!=='Waitlist').length}))
              .catch(()=>({id:s.id,count:0}))
          : Promise.resolve({id:s.id,count:0})
      )).then(res=>{
        const c={};
        res.forEach(r=>{c[r.id]=r.count;});
        setCounts(c);
      });
    }).catch(()=>{});
  },[]);

  useEffect(()=>{loadAll();},[loadAll]);

  // ── Fetch signups ────────────────────────────────────────────
  const fetchSignups = useCallback(()=>{
    if(!sess?.date) return;
    fetch(`/api/session?date=${encodeURIComponent(sess.date)}`)
      .then(r=>r.json()).then(d=>setSignups(d.signups||[])).catch(()=>{});
  },[sess?.date]);

  useEffect(()=>{
    setSignups([]);
    if(sess?.date) fetchSignups();
    const iv=setInterval(fetchSignups,15000);
    return()=>clearInterval(iv);
  },[fetchSignups]);

  // ── Spots ────────────────────────────────────────────────────
  const confirmed  = signups.filter(s=>s.type!=='Waitlist');
  const waitlisted = signups.filter(s=>s.type==='Waitlist');
  const gamesLeft  = sess ? Math.max(0, sess.maxGames-confirmed.filter(s=>s.type!=='Training Only').length) : 0;
  const trainLeft  = sess ? Math.max(0,(sess.maxTraining||0)-confirmed.filter(s=>s.type==='Training Only'||s.type==='Training + Games').length) : 0;

  function getAmt(type){
    if(!sess) return 0;
    if(type==='Games Only') return sess.prices.games||35;
    if(type==='Training Only') return sess.prices.training||0;
    if(type==='Training + Games') return sess.prices.both||0;
    return 0;
  }

  const typeOpts = sess ? [
    {key:'Training Only',    price:sess.prices.training||0,  show:sess.offerTraining,                 full:trainLeft<=0, wait:false},
    {key:'Games Only',       price:sess.prices.games||35,    show:true,                               full:gamesLeft<=0, wait:false},
    {key:'Training + Games', price:sess.prices.both||0,      show:sess.offerTraining&&sess.offerBoth, full:trainLeft<=0||gamesLeft<=0, wait:false},
    {key:'Waitlist',         price:sess.prices.games||35,    show:gamesLeft<=0,                       full:false,        wait:true},
  ].filter(o=>o.show) : [];

  const suggs = showSuggs && form.name.trim().length>1
    ? players.filter(p=>p.name.toLowerCase().startsWith(form.name.trim().toLowerCase())
        && !signups.find(s=>s.name.toLowerCase()===p.name.toLowerCase())).slice(0,6)
    : [];

  // ── Loyalty card (every 16th game free) ───────────────────────
  const [card,setCard]=useState(null);
  const [useFree,setUseFree]=useState(true);
  const [freeUsed,setFreeUsed]=useState(false);
  const [usePackGame,setUsePackGame]=useState(true);
  const [packUsed,setPackUsed]=useState(null);
  const knownName = players.find(p=>p.name.toLowerCase()===form.name.trim().toLowerCase())?.name||'';
  useEffect(()=>{
    if(!knownName){setCard(null);return;}
    let live=true;
    fetch('/api/loyalty?name='+encodeURIComponent(knownName)).then(r=>r.json()).then(d=>{if(live&&!d.error){setCard(d);setUseFree(true);setUsePackGame(true);}}).catch(()=>{});
    return()=>{live=false;};
  },[knownName]);

  // ── Signup ───────────────────────────────────────────────────
  const doSignup = async()=>{
    const name=form.name.trim();
    if(!name){setFormErr('Please enter your name.');return;}
    if(!form.type){setFormErr("Please select what you're joining for.");return;}
    if(signups.find(s=>s.name.toLowerCase()===name.toLowerCase())){
      setFormErr("This name is already on the list. If you're a different person with the same name, please add an initial (e.g. 'Sara M').");
      return;
    }
    setLoading(true); setFormErr('');
    try{
      const isNew=!players.find(p=>p.name.toLowerCase()===name.toLowerCase());
      const res=await fetch('/api/signup',{method:'POST',headers:{'Content-Type':'application/json'},
        body:JSON.stringify({action:'signup',date:sess.date,name,type:form.type,amount:getAmt(form.type),isNew,friend:form.friend.trim(),useFree:!!(card?.available>0&&useFree),usePackGame:!!(card?.pack?.left>0&&usePackGame&&form.type==='Games Only')})});
      const d=await res.json();
      if(d.error==='duplicate'){setFormErr("This name is already signed up. If you have the same name as another player, please add an initial.");return;}
      if(d.error==='strike_block'){setFormErr(`You have ${d.strikes} no-shows in the last 3 months and can only join the waitlist.`);return;}
      if(!res.ok){setFormErr('Something went wrong. Please try again.');return;}
      setStrikes(d.strikes||0);
      setPayFirst(!!d.payFirst);
      setFreeUsed(!!d.freeUsed);
      setPackUsed(d.packUsed?{left:d.packLeft}:null);
      setSubmitted(true);
      fetchSignups(); loadAll();
    }finally{setLoading(false);}
  };

  // ── Remove ───────────────────────────────────────────────────
  const doRemove = async(name,session)=>{
    if(!confirm(`Remove ${name} from the list?`)) return;
    await fetch('/api/signup',{method:'POST',headers:{'Content-Type':'application/json'},
      body:JSON.stringify({action:'remove',date:session.date,name,title:session.title,late:within24h(session)})});
    fetchSignups(); loadAll();
  };

  // ── Publish ──────────────────────────────────────────────────
  const doPublish = async()=>{
    if(!draft.date){alert('Please set a date.');return;}
    setSaving(true);
    try{
      await fetch('/api/signup',{method:'POST',headers:{'Content-Type':'application/json'},
        body:JSON.stringify({action:'publish',session:draft})});
      loadAll();
      setDraft({...DEF,id:genId()}); setEditId(null);
      alert(editId?'Session updated.':'Session published!');
      setAv('social'); setGame(null);
    }finally{setSaving(false);}
  };

  const doClose=async(id)=>{
    if(!confirm('Close this session?')) return;
    const res=await fetch('/api/signup',{method:'POST',headers:{'Content-Type':'application/json'},
      body:JSON.stringify({action:'close',sessionId:id})}).catch(()=>null);
    if(!res||!res.ok){ const d=res?await res.json().catch(()=>({})):{}; alert(d.error||'Could not close the session. Please try again.'); return; }
    if(game?.id===id){ setGame(null); setAv('social'); }
    loadAll();
    if(selId===id) setSelId(null);
    if(gnSess?.id===id) setGnSess(null);
    if(tmSess?.id===id) setTmSess(null);
  };

  // Cancel a game night: comes off the sign-up page and counts as 0 in the money
  const doCancel=async(g)=>{
    if(!confirm(`Cancel ${g.title||'this session'} on ${fmtLong(g.date)}?\n\nIt comes off the sign-up page and won't count in the money (no court cost, no income, no host credit). Remember to tell the players.`)) return;
    const res=await fetch('/api/signup',{method:'POST',headers:{'Content-Type':'application/json'},
      body:JSON.stringify({action:'cancel_session',sessionId:g.id,date:g.date})}).catch(()=>null);
    if(!res||!res.ok){ const d=res?await res.json().catch(()=>({})):{}; alert(d.error||'Could not cancel the session. Please try again.'); return; }
    if(game?.id===g.id){ setGame(null); setAv('social'); }
    loadAll();
    if(selId===g.id) setSelId(null);
    if(gnSess?.id===g.id) setGnSess(null);
    if(tmSess?.id===g.id) setTmSess(null);
  };

  // ── Game Night ───────────────────────────────────────────────
  const loadGn=useCallback(async(s)=>{
    if(!s) return;
    const res=await fetch(`/api/session?date=${encodeURIComponent(s.date)}`);
    const d=await res.json();
    setGnList(d.signups||[]);
    setGnFriends(d.friendRequests||[]);
    setGnNoShows(d.noShows||{});
  },[]);

  useEffect(()=>{if(gnSess) loadGn(gnSess);},[gnSess,loadGn]);

  const gnToggle=async(name,field,val)=>{
    const key=`${name}_${field}`;
    setGnBusy(p=>({...p,[key]:true}));
    // If marking unpaid within 10h — move to waitlist and promote next waitlist player
    if (field==='paid' && val==='No' && within10h(gnSess)) {
      const confirmed = window.confirm(`It's within 10 hours of the session. Moving ${name} to the waitlist and promoting the next waitlist player. Continue?`);
      if (!confirmed) { setGnBusy(p=>{const n={...p};delete n[key];return n;}); return; }
      await fetch('/api/signup',{method:'POST',headers:{'Content-Type':'application/json'},
        body:JSON.stringify({action:'bump_to_waitlist',date:gnSess.date,name,title:gnSess.title})});
      await loadGn(gnSess);
      setGnBusy(p=>{const n={...p};delete n[key];return n;});
      return;
    }
    setGnList(prev=>prev.map(s=>s.name===name?{...s,[field]:val}:s));
    await fetch('/api/signup',{method:'POST',headers:{'Content-Type':'application/json'},
      body:JSON.stringify({action:'update_signup',date:gnSess.date,name,field,value:val})});
    setGnBusy(p=>{const n={...p};delete n[key];return n;});
  };

  const gnRate=async(name,field,val)=>{
    const key=`${name}_${field}`;
    setGnBusy(p=>({...p,[key]:true}));
    // Case-insensitive match so visual update sticks regardless of name casing
    const nl=name.toLowerCase();
    setPlayers(prev=>prev.map(p=>p.name.toLowerCase()===nl?{...p,[field]:val}:p));
    const res=await fetch('/api/signup',{method:'POST',headers:{'Content-Type':'application/json'},
      body:JSON.stringify({action:'rate_player',name,field,value:val})});
    const d=await res.json().catch(()=>({}));
    if(d.notFound){
      // Player name in session doesn't match Players sheet — try to reload
      console.warn('rate_player notFound for:',name,'matched:',d.matched);
    }
    setGnBusy(p=>{const n={...p};delete n[key];return n;});
  };

  // ── Mark host ────────────────────────────────────────────────
  const markHost = async (name, isHost) => {
    setGnBusy(p => ({...p, [`${name}_host`]: true}));
    setGnList(prev => prev.map(s => s.name === name
      ? {...s, host: isHost ? 'Yes' : 'No', paid: isHost ? 'Yes' : s.paid, amount: isHost ? 0 : s.amount}
      : s));
    await fetch('/api/signup', {
      method: 'POST', headers: {'Content-Type': 'application/json'},
      body: JSON.stringify({action: 'mark_host', date: gnSess.date, name, isHost}),
    });
    setGnBusy(p => { const n={...p}; delete n[`${name}_host`]; return n; });
  };

  // ── Remove player (admin) ───────────────────────────────────
  const removePlayer = async (name) => {
    if (!confirm(`Remove ${name} from the list? This will promote the next waitlist player if applicable.`)) return;
    setGnBusy(p => ({...p, [`${name}_remove`]: true}));
    const res = await fetch('/api/signup', {
      method: 'POST', headers: {'Content-Type': 'application/json'},
      body: JSON.stringify({action:'remove', date:gnSess.date, name, title:gnSess.title, late:true}),
    });
    const d = await res.json();
    await loadGn(gnSess);
    setGnBusy(p => { const n={...p}; delete n[`${name}_remove`]; return n; });
    if (d.promoted) alert(`${name} removed. ${d.promoted} promoted from waitlist.`);
  };

  // ── Promote waitlist player (admin manual) ─────────────────
  const promotePlayer = async (name) => {
    setGnBusy(p => ({...p, [`${name}_promote`]: true}));
    const res = await fetch('/api/signup', {
      method: 'POST', headers: {'Content-Type': 'application/json'},
      body: JSON.stringify({action: 'promote_waitlist', date: gnSess.date, name}),
    });
    const d = await res.json();
    await loadGn(gnSess);
    setGnBusy(p => { const n={...p}; delete n[`${name}_promote`]; return n; });
    if (d.success) alert(`${name} moved to the main list.`);
    else alert('Failed: ' + (d.error || 'unknown error'));
  };

  // ── Teams ────────────────────────────────────────────────────
  // Load fresh eligible pool from live signups (ignores any saved teams)
  const loadFreshPool=useCallback(async(s)=>{
    if(!s) return;
    const [sessionRes, playerRes] = await Promise.all([
      fetch(`/api/session?date=${encodeURIComponent(s.date)}`).then(r=>r.json()).catch(()=>({})),
      fetch('/api/signup').then(r=>r.json()).catch(()=>({})),
    ]);
    const freshPlayers = playerRes.players || players;
    setTmFriends(sessionRes.friendRequests||[]);
    const eligible=(sessionRes.signups||[]).filter(p=>p.type!=='Waitlist'&&p.type!=='Training Only'&&(p.paid==='Yes'||p.paid==='Cash'||p.host==='Yes'));
    const enriched=eligible.map(p=>{
      const pl=freshPlayers.find(pp=>pp.name.toLowerCase()===p.name.toLowerCase());
      return{...p,
        rating: pl?.rating||p.rating||'',
        setter: pl?.setter==='Setter' || p.setter==='Setter',
        attack: pl?.attack||'',
        receive: pl?.receive||'',
        gender: pl?.gender||''
      };
    });
    setTmPool(enriched); setTmTeams([]); setTmSaved(false);
  },[players]);

  // Load teams tab — shows saved teams if they exist, otherwise loads fresh pool
  const loadTm=useCallback(async(s)=>{
    if(!s) return;

    const [sessionRes, playerRes, savedTeamsRes] = await Promise.all([
      fetch(`/api/session?date=${encodeURIComponent(s.date)}`).then(r=>r.json()).catch(()=>({})),
      fetch('/api/signup').then(r=>r.json()).catch(()=>({})),
      fetch('/api/signup', {method:'POST', headers:{'Content-Type':'application/json'},
        body:JSON.stringify({action:'load_teams', date:s.date})}).then(r=>r.json()).catch(()=>({})),
    ]);

    const freshPlayers = playerRes.players || players;
    setTmFriends(sessionRes.friendRequests||[]);

    // If saved teams exist for this date, show them
    if (savedTeamsRes.teams && savedTeamsRes.teams.length > 0) {
      const enrichedTeams = savedTeamsRes.teams.map(t => ({
        ...t,
        players: t.players.map(p => {
          const pl = freshPlayers.find(pp => pp.name.toLowerCase()===p.name.toLowerCase());
          return {...p, rating:pl?.rating||p.rating||'', setter:p.setter||pl?.setter==='Setter', attack:pl?.attack||'', receive:pl?.receive||''};
        })
      }));
      setTmTeams(enrichedTeams);
      setTmPool([]);
      setTmSaved(true); setTmForcePool(false);
      return;
    }

    // No saved teams — load eligible players into pool
    const eligible=(sessionRes.signups||[]).filter(p=>p.type!=='Waitlist'&&p.type!=='Training Only'&&(p.paid==='Yes'||p.paid==='Cash'||p.host==='Yes'));
    const enriched=eligible.map(p=>{
      const pl=freshPlayers.find(pp=>pp.name.toLowerCase()===p.name.toLowerCase());
      return{...p,
        rating: pl?.rating||p.rating||'',
        setter: pl?.setter==='Setter' || p.setter==='Setter',
        attack: pl?.attack||'',
        receive: pl?.receive||'',
        gender: pl?.gender||''
      };
    });
    setTmPool(enriched); setTmTeams([]); setTmSaved(false);
  },[players]);

  useEffect(()=>{if(tmSess){if(tmForcePool) loadFreshPool(tmSess); else loadTm(tmSess);}},[tmSess,loadTm,loadFreshPool,tmForcePool]);

  // Even teams (level, setters, men/women) that keep friend requests together where possible — see lib/teams.js
  const autoBalance=()=>{
    const pool=tmPool.length?tmPool:tmTeams.flatMap(t=>t.players);
    if(!pool.length) return;
    const n=Math.min(tmCount,pool.length);
    const r=buildTeams(pool,n,tmFriends);
    setTmTeams(TEAM_COLORS.slice(0,n).map((c,i)=>({color:c,players:r.teams[i]||[]})));
    setTmPool([]);
    setTmNote(r.pairs?`Friend requests kept together: ${r.kept} of ${r.pairs}`:'');
  };

  // Friend requests matched to players in this game (names are typed freely, so they are matched loosely)
  const tmPairsNow=friendPairs([...tmPool,...tmTeams.flatMap(t=>t.players)],tmFriends);
  const tmPartners=name=>tmPairsNow.filter(pr=>pr.includes(name)).map(pr=>pr[0]===name?pr[1]:pr[0]);

  const teamAvg=t=>{
    const rs=t.players.map(p=>parseInt(p.rating)).filter(r=>!isNaN(r));
    return rs.length?(rs.reduce((a,b)=>a+b,0)/rs.length).toFixed(1):'—';
  };

  const onDragStart=(p,from)=>setTmDrag({p,from});
  const onDragOver=(e,to)=>{e.preventDefault();setTmOver(to);};
  const onDrop=(e,to)=>{
    e.preventDefault();
    if(!tmDrag||tmDrag.from===to){setTmOver(null);return;}
    const{p,from}=tmDrag;
    if(from==='pool') setTmPool(prev=>prev.filter(x=>x.name!==p.name));
    else setTmTeams(prev=>prev.map(t=>t.color===from?{...t,players:t.players.filter(x=>x.name!==p.name)}:t));
    if(to==='pool') setTmPool(prev=>[...prev,p]);
    else setTmTeams(prev=>prev.map(t=>t.color===to?{...t,players:[...t.players,p]}:t));
    setTmDrag(null); setTmOver(null);
  };

  const saveTm=async()=>{
    await fetch('/api/signup',{method:'POST',headers:{'Content-Type':'application/json'},
      body:JSON.stringify({action:'save_teams',date:tmSess.date,teams:tmTeams,title:tmSess.title})});
    setTmSaved(true); setTmForcePool(false);
  };

  // ── History ──────────────────────────────────────────────────
  const loadHist=useCallback(async()=>{
    setHistLoading(true); setHistSearched(true);
    try{
      const p=new URLSearchParams();
      if(histF.name) p.set('name',histF.name);
      if(histF.paid) p.set('paid',histF.paid);
      if(histF.attended) p.set('attended',histF.attended);
      if(histF.from) p.set('from',histF.from);
      if(histF.to) p.set('to',histF.to);
      const res=await fetch(`/api/session?${p}&limit=2000`);
      const d=await res.json();
      const groups={};
      for(const s of(d.signups||[])){
        if(!groups[s.date]) groups[s.date]=[];
        groups[s.date].push(s);
      }
      const parse=str=>{
        const months={Jan:0,Feb:1,Mar:2,Apr:3,May:4,Jun:5,Jul:6,Aug:7,Sep:8,Oct:9,Nov:10,Dec:11};
        const m=str.match(/(\d+)\s+(\w+)\s+(\d+)/);
        return m?new Date(m[3],months[m[2]],m[1]):new Date(0);
      };
      setHistGroups(Object.entries(groups).sort((a,b)=>parse(b[0])-parse(a[0])));
    }finally{setHistLoading(false);}
  },[histF]);

  // ── Who list component ───────────────────────────────────────
  const WhoList=({session,list,isAdmin=false})=>{
    const locked=within24h(session);
    const main=list.filter(s=>s.type!=='Waitlist');
    const wait=list.filter(s=>s.type==='Waitlist');
    return(
      <div className="who">
        <div className="who-hdr">
          Who's coming · {main.length} player{main.length!==1?'s':''}
          {wait.length>0&&<span style={{color:'#e5383b',marginLeft:6}}>· {wait.length} waitlist</span>}
        </div>
        {['Games Only','Training + Games','Training Only'].map(type=>{
          const g=main.filter(s=>s.type===type);
          if(!g.length) return null;
          return(
            <div key={type}>
              <div className="who-lbl">{type}</div>
              <div className="chips">
                {g.map((s,i)=>(
                  <div key={i} className="chip">
                    <span className="chip-n">{i+1}</span>
                    {s.name}
                    {(isAdmin||!locked)
                      ? <button className="chip-del" aria-label={`Remove ${s.name}`} onClick={()=>doRemove(s.name,session)}><Icon n="x" size={16} stroke={2.2}/></button>
                      : <span style={{color:'#c7c7cc',display:'flex'}}><Icon n="lock" size={14}/></span>
                    }
                  </div>
                ))}
              </div>
            </div>
          );
        })}
        {wait.length>0&&(
          <div>
            <div className="who-lbl" style={{color:'#e5383b'}}>Waitlist</div>
            <div className="chips">
              {wait.map((s,i)=>(
                <div key={i} className="chip chip-wait">
                  <span className="chip-n">{i+1}</span>
                  {s.name}
                  {(isAdmin||!locked)
                    ? <button className="chip-del" aria-label={`Remove ${s.name}`} onClick={()=>doRemove(s.name,session)}><Icon n="x" size={16} stroke={2.2}/></button>
                    : <span style={{color:'#f2a3a3',display:'flex'}}><Icon n="lock" size={14}/></span>
                  }
                </div>
              ))}
            </div>
          </div>
        )}
      </div>
    );
  };

  // ── Rating panel ─────────────────────────────────────────────
  const RatePanel=({s,histDate})=>{
    const pl=players.find(p=>p.name.toLowerCase()===s.name.toLowerCase());
    const date=histDate||gnSess?.date;
    const prefix=histDate?`hist_${s.name}`:s.name;
    return(
      <div className="gn-expand">
        <div className="rate-row">
          <span className="rate-lbl">Rating</span>
          <div className="rbtns">
            {[1,2,3,4,5,6].map(n=>(
              <button key={n} className={`rb${(pl?.rating||s.rating)===String(n)?' on':''}`}
                onClick={()=>{gnRate(s.name,'rating',String(n));if(histDate) setHistRows(prev=>prev.map(r=>r.name===s.name?{...r,rating:String(n)}:r));}}>
                {gnBusy[`${s.name}_rating`]?'…':n}
              </button>
            ))}
          </div>
          <span style={{fontSize:12,color:'#8e8e93',marginLeft:4}}>{LEVEL_MAP[pl?.rating]||''}</span>
        </div>
        <div className="rate-row">
          <span className="rate-lbl">Attack</span>
          <div className="rbtns">{[1,2,3,4,5,6].map(n=><button key={n} className={`rb${pl?.attack===String(n)?' on':''}`} onClick={()=>gnRate(s.name,'attack',String(n))}>{n}</button>)}</div>
        </div>
        <div className="rate-row">
          <span className="rate-lbl">Receive</span>
          <div className="rbtns">{[1,2,3,4,5,6].map(n=><button key={n} className={`rb${pl?.receive===String(n)?' on':''}`} onClick={()=>gnRate(s.name,'receive',String(n))}>{n}</button>)}</div>
        </div>
        <div className="rate-row">
          <span className="rate-lbl">Setter</span>
          <div className="rbtns">
            <button className={`rb rb-wide${pl?.setter==='Setter'?' setter-on':''}`}
              onClick={()=>gnRate(s.name,'setter',pl?.setter==='Setter'?'':'Setter')}>
              {pl?.setter==='Setter'?<><Icon n="check" size={16} stroke={2.4}/>Setter</>:'Setter'}
            </button>
          </div>
        </div>
        {!histDate && (
          <div style={{marginTop:10,paddingTop:10,borderTop:'1px solid #f1f5f9'}}>
            <button
              onClick={()=>markHost(s.name, s.host!=='Yes')}
              className={s.host==='Yes'?'btn-outline':'btn-outline'} style={{width:'100%',marginBottom:8,
                background: s.host==='Yes' ? '#e8f7ee' : undefined, color: s.host==='Yes' ? '#1f9d55' : undefined}}>
              {gnBusy[`${s.name}_host`] ? '…' : s.host==='Yes' ? 'Host · tap to undo' : 'Mark as host'}
            </button>
            <button
              onClick={()=>removePlayer(s.name)}
              className="btn-danger" style={{width:'100%',marginBottom:8}}>
              {gnBusy[`${s.name}_remove`] ? 'Removing…' : 'Remove from list'}
            </button>
            <div style={{fontSize:12,color:'#8e8e93',textAlign:'center'}}>Removing promotes the next waitlist player</div>
          </div>
        )}
      </div>
    );
  };

  return(
    <div style={{minHeight:'100vh',background:'#f2f2f7',color:'#1c1c1e'}} className={view==='admin'&&me&&!me.mustChange&&tabsFor.length>0?'has-tabbar':''}>
      <style>{CSS}</style>

      {/* Top bar */}
      <header className="top">
        <div className="top-in">
          <button className="brand" style={{background:'none',border:'none'}} onClick={()=>{setView('signup');setSelId(null);}}>
            <img src={LOGO} alt="Oasis Volleyball Club"/>
          </button>
          {view==='signup'
            ? <button className="top-link" onClick={()=>setView('admin')}><Icon n="lock" size={17}/>Staff</button>
            : <button className="top-link" onClick={()=>setView('signup')}>Sign-up page</button>}
        </div>
      </header>

      {/* ══ SIGN UP ══ */}
      {view==='signup'&&(
        <div className="page">
          {sessions.length===0?(
            <>
              <div className="empty">
                <div className="empty-icon"><Icon n="ball" size={34}/></div>
                <div className="empty-title">No sessions open yet</div>
                <div className="empty-sub">Check back soon or join our WhatsApp group for updates.</div>
              </div>
              <a href={WA_GROUP} target="_blank" rel="noreferrer" className="wa">
                <span className="wa-ico"><Icon n="chat" size={22} stroke={2}/></span>
                <div className="wa-txt"><strong>Join our WhatsApp group</strong>Be the first to know about upcoming sessions</div>
                <span className="wa-arr"><Icon n="chevron" size={20}/></span>
              </a>
            </>
          ):!selId?(
            <div className="pad">
              <div style={{padding:'6px 4px 14px'}}><div className="ltitle">Upcoming games</div><div className="lsub">Tap a session to sign up</div></div>
              {sessions.map(s=>{
                const pl=s.offerTraining?`${s.prices.training}–${s.prices.both} AED`:`${s.prices.games||35} AED`;
                const rem=Math.max(0,s.maxGames-(counts[s.id]||0));
                return(
                  <div key={s.id} className="pick" onClick={()=>{setSelId(s.id);setSubmitted(false);setForm({name:'',type:'',friend:''});setFormErr('');}}>
                    <div className="pick-head">
                      <div className="pick-title">{s.title}</div>
                      <div className="pick-price">{pl}</div>
                    </div>
                    <div className="pick-meta"><Icon n="calendar" size={18}/>{fmtLong(s.date)}</div>
                    <div className="pick-meta"><Icon n="clock" size={18}/>{s.time}</div>
                    <div className="pick-meta"><Icon n="pin" size={18}/>{s.location}</div>
                    <div className="pick-meta"><Icon n="person" size={18}/>Hosted by {s.hosts}</div>
                    <div className="pick-spots">
                      <div className="psn">
                        <div className="psn-n" style={{color:rem===0?'#e5383b':rem<=5?'#f59e0b':'#1f9d55'}}>{rem}</div>
                        <div className="psn-l">spots left</div>
                      </div>
                      <div className="psn">
                        <div className="psn-n" style={{color:'#0d1b5e'}}>{counts[s.id]||0}</div>
                        <div className="psn-l">signed up</div>
                      </div>
                    </div>
                  </div>
                );
              })}
              <a href={WA_GROUP} target="_blank" rel="noreferrer" className="wa" style={{marginTop:4}}>
                <span className="wa-ico"><Icon n="chat" size={22} stroke={2}/></span>
                <div className="wa-txt"><strong>Join our WhatsApp group</strong>Stay updated on upcoming sessions</div>
                <span className="wa-arr"><Icon n="chevron" size={20}/></span>
              </a>
            </div>
          ):sess?(
            <>
              <div className="banner">
                <div className="banner-glow"/>
                <button className="back-btn" style={{color:'#fff',marginBottom:6,marginLeft:-6}} onClick={()=>{setSelId(null);setSubmitted(false);}}>
                  <Icon n="back" size={22}/>All sessions
                </button>
                <div className="banner-tag">Oasis Volleyball Club</div>
                <div className="banner-title">{sess.title}</div>
                <div className="banner-row"><Icon n="calendar" size={18}/>{fmtLong(sess.date)}</div>
                <div className="banner-row"><Icon n="clock" size={18}/>{sess.time}</div>
                <div className="banner-row">
                  <Icon n="pin" size={18}/>{sess.mapUrl
                    ? <a href={sess.mapUrl} target="_blank" rel="noreferrer">{sess.location}</a>
                    : sess.location}
                </div>
                <div className="banner-row"><Icon n="person" size={18}/>Hosted by {sess.hosts}</div>
                {sess.notes&&<div className="banner-row" style={{marginTop:4}}><Icon n="info" size={18}/>{sess.notes}</div>}
              </div>

              <div className="spots-bar">
                {sess.offerTraining&&(
                  <div className="spot">
                    <div className="spot-n" style={{color:trainLeft===0?'#e5383b':trainLeft<=3?'#f59e0b':'#1f9d55'}}>{trainLeft}</div>
                    <div className="spot-l">Training</div>
                  </div>
                )}
                <div className="spot">
                  <div className="spot-n" style={{color:gamesLeft===0?'#e5383b':gamesLeft<=5?'#f59e0b':'#1f9d55'}}>{gamesLeft}</div>
                  <div className="spot-l">Spots left</div>
                </div>
                <div className="spot">
                  <div className="spot-n" style={{color:'#0d1b5e'}}>{confirmed.length}</div>
                  <div className="spot-l">Signed up</div>
                </div>
                {waitlisted.length>0&&(
                  <div className="spot">
                    <div className="spot-n" style={{color:'#e5383b'}}>{waitlisted.length}</div>
                    <div className="spot-l">Waitlist</div>
                  </div>
                )}
              </div>

              <div className="price-bar">
                {sess.offerTraining&&<div className="pc"><div className="pa">{sess.prices.training} AED</div><div className="pl">Training</div></div>}
                <div className="pc"><div className="pa">{sess.prices.games||35} AED</div><div className="pl">Games</div></div>
                {sess.offerTraining&&sess.offerBoth&&<div className="pc"><div className="pa">{sess.prices.both} AED</div><div className="pl">Both</div></div>}
              </div>

              {submitted?(
                <>
                  <div className="succ">
                    <div className="succ-icon" style={form.type==='Waitlist'?{background:'#fff4e0',color:'#b86e00'}:null}><Icon n={form.type==='Waitlist'?'clock':'check'} size={32} stroke={2.4}/></div>
                    <div className="succ-h">{payFirst||form.type==='Waitlist'?"You're on the waitlist!":"You're in!"}</div>
                    {payFirst?(
                      <div className="succ-sub">
                        Because you missed a recent game, please pay <b>{getAmt(form.type)} AED by bank transfer</b> and send us the receipt on WhatsApp. We will move you onto the list as soon as we receive it.
                      </div>
                    ):(
                    <div className="succ-sub">
                      {form.type==='Waitlist'
                        ? `We'll let you know if a spot opens, ${form.name}!`
                        : freeUsed ? `See you on the court, ${form.name}! This one is your free game, nothing to pay.`
                        : packUsed ? `See you on the court, ${form.name}! Paid from your pack: ${packUsed.left} game${packUsed.left===1?'':'s'} left.`
                        : `See you on the court, ${form.name}! Please pay by bank transfer or Aani at least 24 hours before the game, or your spot moves to the waitlist.`}
                    </div>)}
                    {form.type!=='Waitlist'&&<div className="pill-navy">{form.type} · {freeUsed?'Free game':packUsed?'Paid from pack':`${getAmt(form.type)} AED`}</div>}
                    {strikes>0&&!payFirst&&<div className="alert-warn" style={{marginTop:12,textAlign:'left'}}><Icon n="alert" size={18} style={{marginTop:1}}/><span>You have {strikes} no-show{strikes>1?'s':''} in the last 3 months. Please attend or cancel in advance.</span></div>}
                    <button onClick={()=>{setSubmitted(false);setFreeUsed(false);setPackUsed(null);setForm({name:'',type:'',friend:''}); }}
                      className="btn-outline" style={{marginTop:18}}>
                      Sign up another player
                    </button>
                  </div>

                  {form.type!=='Waitlist'&&!freeUsed&&!packUsed&&(
                    <div className="pay-box">
                      <div className="pay-title">Pay {getAmt(form.type)} AED</div>
                      <div className="pay-m">
                        <div className="pay-mname">Aani (instant · free)</div>
                        <div className="pay-detail">Open your banking app, choose Aani, then Scan to pay. On your phone, save this code as a photo and pick it from your gallery on the scan screen.</div>
                        <img src={AANI_QR} alt="Aani QR code for Keri Zeller Sports Clubs" width={180} height={180} style={{display:'block',margin:'10px auto 0',borderRadius:12,background:'#fff'}}/>
                        <a href={AANI_QR} download="OVC-Aani-QR.png" style={{display:'block',textAlign:'center',fontSize:14,fontWeight:600,color:'#0b8f84',marginTop:6}}>Save the code</a>
                      </div>
                      <div className="pay-m">
                        <div className="pay-mname">Bank transfer</div>
                        <div className="pay-detail">
                          Bank: <strong>{BANK_NAME}</strong><br/>
                          Name: <strong>{BANK_HOLDER}</strong><br/>
                          IBAN: <strong>{BANK_IBAN}</strong>{' '}
                          <button type="button" onClick={()=>{try{navigator.clipboard.writeText(BANK_IBAN.replace(/\s/g,''));}catch{}}} style={{border:'none',background:'none',color:'#0b8f84',fontWeight:600,font:'inherit',cursor:'pointer',padding:0}}>Copy</button><br/>
                          SWIFT: <strong>{BANK_SWIFT}</strong><br/>
                          Reference: <strong>your name</strong>
                        </div>
                      </div>
                      <div style={{fontSize:13,color:'#8e8e93',marginTop:10,lineHeight:1.5}}>
                        Pay at least 24 hours before the game, or your spot moves to the waitlist. No cash payments.
                      </div>
                      <div style={{fontSize:13,color:'#0d1b5e',marginTop:10,lineHeight:1.5,background:'#eef0fb',borderRadius:10,padding:'8px 10px'}}>
                        <strong>Pay ahead:</strong> 5 games for 175 AED or 10 games for 350 AED, valid 3 months. Transfer the amount with "Pack" and your name as the reference; Keri adds it to your card and your games are paid automatically.
                      </div>
                    </div>
                  )}

                  <div className="policy">
                    <strong>Cancellation Policy</strong>
                    Pay by bank transfer or Aani at least 24 hours before the game, or you will be moved to the waitlist. No cash payments, unless agreed with Keri directly. If you cancel less than 24 hours before the session, you are still required to pay for the session or find a replacement for your spot. Multiple late cancellations or no-shows will result in being placed on the waitlist for future sessions.
                  </div>

                  <WhoList session={sess} list={signups}/>
                </>
              ):(
                <div className="pad">
                  <div className="fl">
                    <label className="lbl">Your name</label>
                    <div className="sugg-wrap">
                      <input className="inp" placeholder="First name and initial" value={form.name}
                        onChange={e=>{setForm(p=>({...p,name:e.target.value}));setFormErr('');setShowSuggs(true);}}
                        onFocus={()=>setShowSuggs(true)}
                        onBlur={()=>setTimeout(()=>setShowSuggs(false),300)}
                        autoComplete="off"/>
                      {suggs.length>0&&(
                        <div className="suggs">
                          {suggs.map(p=><div key={p.name} className="sugg" onClick={()=>{setForm(f=>({...f,name:p.name}));setShowSuggs(false);}}>{p.name}</div>)}
                        </div>
                      )}
                    </div>
                  </div>

                  {card&&<LoyaltyCard card={card} useFree={useFree} setUseFree={setUseFree} usePackGame={usePackGame} setUsePackGame={setUsePackGame} gamesOnly={form.type==='Games Only'}/>}

                  <label className="lbl">I'm joining for…</label>
                  {typeOpts.map(o=>(
                    <button key={o.key} className={`tbtn${form.type===o.key?' sel':''}${o.wait?' wait':''}`}
                      disabled={o.full} onClick={()=>setForm(p=>({...p,type:o.key}))}>
                      <div>
                        <div className="tbtn-l">
                          {o.wait?'Join the waitlist':o.key}
                          {o.full&&<span style={{fontSize:12,color:'#e5383b',marginLeft:8,fontWeight:700}}>FULL</span>}
                        </div>
                        {o.wait&&<div className="tbtn-sub">Only payable if your spot is confirmed</div>}
                      </div>
                      <div>
                        <div className={`tbtn-price${o.wait?' red':''}`}>{o.price} AED</div>
                        {o.wait&&<div className="tbtn-psub">if confirmed</div>}
                      </div>
                    </button>
                  ))}

                  <div style={{marginBottom:16}}>
                    <button className="btn-ghost" onClick={()=>setShowFriend(p=>!p)}>
                      {showFriend?'Hide':<><Icon n="plus" size={18}/>Playing with someone?</>}
                    </button>
                    {showFriend&&(
                      <div style={{marginTop:8}}>
                        <input className="inp" placeholder="Who are you hoping to play with?" value={form.friend}
                          onChange={e=>setForm(p=>({...p,friend:e.target.value}))}/>
                        <div style={{fontSize:13,color:'#8e8e93',marginTop:5}}>We'll do our best to put you on the same team.</div>
                      </div>
                    )}
                  </div>

                  <button className="btn-primary btn-teal" onClick={doSignup} disabled={loading}>
                    {loading?'Signing up…':'Sign me up'}
                  </button>
                  {formErr&&<div className="alert-err"><Icon n="alert" size={18} style={{marginTop:1}}/><span>{formErr}</span></div>}

                  {signups.length>0&&(
                    <>
                      <div className="policy" style={{marginTop:16}}>
                        <strong>Cancellation Policy</strong>
                        Pay by bank transfer or Aani at least 24 hours before the game, or you will be moved to the waitlist. No cash payments, unless agreed with Keri directly. If you cancel less than 24 hours before the session, you are still required to pay for the session or find a replacement for your spot. Multiple late cancellations or no-shows will result in being placed on the waitlist for future sessions.
                      </div>
                      <WhoList session={sess} list={signups}/>
                    </>
                  )}
                </div>
              )}
              <a href={WA_GROUP} target="_blank" rel="noreferrer" className="wa" style={{margin:'0 16px 24px'}}>
                <span className="wa-ico"><Icon n="chat" size={22} stroke={2}/></span>
                <div className="wa-txt"><strong>Not in our WhatsApp group?</strong>Join to stay updated</div>
                <span className="wa-arr"><Icon n="chevron" size={20}/></span>
              </a>
            </>
          ):null}
        </div>
      )}

      {/* ══ ADMIN ══ */}
      {view==='admin'&&(
        me===undefined?(
          <div className="pad" style={{textAlign:'center',color:'#6e6e73',paddingTop:60}}>Checking login…</div>
        ):!me?(
          <LoginCard onLogin={setMe}/>
        ):me.mustChange?(
          <SetPasswordCard me={me} onDone={setMe}/>
        ):(
          <>
            {!['home','kids'].includes(av)&&(
              <div className="lhead page" style={{paddingBottom:2}}>
                {(SOCIAL_KEYS.includes(av)||av==='game')&&(
                  <button className="back-btn" style={{marginLeft:-6,marginBottom:0,minHeight:36,padding:0}} onClick={()=>goSection('social')}><Icon n="back" size={20}/>Social games</button>
                )}
                <div className="ltitle">{av==='game'&&game?new Date(game.date+'T00:00:00').toLocaleDateString('en-GB',{weekday:'long',day:'numeric',month:'short'}):av==='setup'?(editId?'Edit session':'New session'):(TITLES[av]||'')}</div>
                {av==='game'&&game&&<div className="lsub">{game.time} · {game.location}</div>}
              </div>
            )}
            {tabsFor.length>0&&(
              <nav className="tabbar" aria-label="Admin">
                <div className="tabbar-in">
                  <button className={`tab${av==='home'?' on':''}`} onClick={()=>goSection('home')}>
                    <Icon n="home" size={25} stroke={av==='home'?2:1.6}/><span>Home</span>
                  </button>
                  {AREAS.filter(a=>hasArea(a.key)).map(a=>{const on=areaOf(av)===a.key;return(
                    <button key={a.key} className={`tab${on?' on':''}`} onClick={()=>goSection(a.key)}>
                      <Icon n={a.icon} size={25} stroke={on?2:1.6}/><span>{a.short}</span>
                    </button>
                  );})}
                </div>
              </nav>
            )}
            {av==='home'&&(()=>{
              const hour=new Date().getHours();
              const next=[...sessions].sort((a,b)=>a.date.localeCompare(b.date))[0];
              const nextTxt=next?`Next game ${new Date(next.date+'T00:00:00').toLocaleDateString('en-GB',{weekday:'short',day:'numeric',month:'short'})} · ${counts[next.id]||0} signed up`:null;
              return(
                <div className="page pad" style={{paddingTop:18}}>
                  <div style={{padding:'0 4px 18px'}}>
                    <div className="lsub" style={{marginTop:0,marginBottom:2}}>{new Date().toLocaleDateString('en-GB',{weekday:'long',day:'numeric',month:'long'})}</div>
                    <div className="ltitle">Good {hour<12?'morning':hour<18?'afternoon':'evening'}, {me.name}</div>
                  </div>
                  {tabsFor.includes('dash')&&<Dashboard isAdmin={String(me.role||'').split(',').includes('admin')} hasKids={tabsFor.includes('kids')} go={goSection}/>}
                  <div className="dash">
                    {AREAS.filter(a=>hasArea(a.key)).map(a=>(
                      <button key={a.key} className="dtile" onClick={()=>goSection(a.key)}>
                        <span className="dico" style={{background:a.color}}><Icon n={a.icon} size={26} stroke={1.9}/></span>
                        <span className="dlabel">{a.label}</span>
                        <span className="dsub">{a.key==='social'&&nextTxt?nextTxt:a.sub}</span>
                      </button>
                    ))}
                  </div>
                  <LinksCard isAdmin={String(me.role||'').split(',').includes('admin')}/>
                  <div className="sec" style={{marginTop:28}}>Your account</div>
                  {tabsFor.includes('team')&&(
                    <div className="glist">
                      <button className="grow" onClick={()=>goSection('team')}>
                        <span className="gi" style={{background:'#636366'}}><Icon n="key" size={17} stroke={2}/></span>
                        <span className="gt">Logins<span style={{display:'block',fontSize:13,color:'#6e6e73',marginTop:1}}>Staff accounts and activity</span></span>
                        <span className="gc"><Icon n="chevron" size={18}/></span>
                      </button>
                    </div>
                  )}
                  <UserBar me={me} onChange={setMe}/>
                </div>
              );
            })()}
            {av==='social'&&(
              <div className="page pad" style={{paddingTop:8}}>
                <div className="sec" style={{marginTop:6}}>Games</div>
                {sessions.length===0&&<div className="alert-info" style={{marginBottom:12}}>No games open for sign-up.</div>}
                {[...sessions].sort((a,b)=>a.date.localeCompare(b.date)).map(s=>{
                  const n=counts[s.id]||0, left=Math.max(0,(s.maxGames||0)-n);
                  return(
                    <button key={s.id} className="pick" style={{width:'100%',border:'none',textAlign:'left',display:'block'}} onClick={()=>openGame(s)}>
                      <div className="pick-head" style={{marginBottom:4}}>
                        <div className="pick-title">{new Date(s.date+'T00:00:00').toLocaleDateString('en-GB',{weekday:'long',day:'numeric',month:'short'})}</div>
                        <span style={{color:'#c7c7cc'}}><Icon n="chevron" size={20}/></span>
                      </div>
                      <div className="pick-meta"><Icon n="clock" size={18}/>{s.time}</div>
                      <div className="pick-meta"><Icon n="pin" size={18}/>{s.location}</div>
                      <div className="pick-spots">
                        <div className="psn"><div className="psn-n" style={{color:'#0d1b5e'}}>{n}</div><div className="psn-l">signed up</div></div>
                        <div className="psn"><div className="psn-n" style={{color:left===0?'#e5383b':left<=5?'#b86e00':'#1f9d55'}}>{left}</div><div className="psn-l">spots left</div></div>
                      </div>
                    </button>
                  );
                })}
                {tabsFor.includes('sstats')&&(
                  <button className="btn-primary" style={{marginTop:4,background:'#d4537e'}} onClick={()=>goSection('sstats')}>
                    <Icon n="chart" size={19}/>Game stats
                  </button>
                )}
                {tabsFor.includes('setup')&&(
                  <button className="btn-primary" style={{marginTop:4}} onClick={()=>{setDraft({...DEF,id:genId()});setEditId(null);goSection('setup');}}>
                    <Icon n="plus" size={19}/>New session
                  </button>
                )}
                <div className="sec" style={{marginTop:28}}>More</div>
                <div className="glist">
                  {SOCIAL.filter(t=>['players','packs','history'].includes(t.key)&&tabsFor.includes(t.key)).map(t=>(
                    <button key={t.key} className="grow" onClick={()=>goSection(t.key)}>
                      <span className="gi" style={{background:t.color}}><Icon n={t.icon} size={17} stroke={2}/></span>
                      <span className="gt">{t.label}<span style={{display:'block',fontSize:13,color:'#6e6e73',marginTop:1}}>{t.key==='players'?`${players.length} players · ratings and setters`:t.sub}</span></span>
                      <span className="gc"><Icon n="chevron" size={18}/></span>
                    </button>
                  ))}
                </div>
              </div>
            )}
            {av==='game'&&game&&(
              <div className="page" style={{padding:'10px 16px 0'}}>
                <div className="n-sel" style={{marginBottom:4}}>
                  {[['players','Players'],['teams','Teams'],['stats','Stats'],['details','Details']].filter(([k])=>(k!=='teams'||tabsFor.includes('teams'))&&(k!=='stats'||tabsFor.includes('sstats'))).map(([k,l])=>(
                    <button key={k} className={`n-btn${gtab===k?' on':''}`} onClick={()=>setGtab(k)}>{l}</button>
                  ))}
                </div>
              </div>
            )}
            {av==='game'&&game&&gtab==='stats'&&tabsFor.includes('sstats')&&<StatsAdmin key={game.id} role={me.role} group="social" date={game.date}/>}
            {av==='game'&&game&&gtab==='details'&&(()=>{
              const n=counts[game.id]||0;
              return(
                <div className="page pad">
                  <div className="card" style={{padding:'4px 16px'}}>
                    {[['Title',game.title],['Signed up',`${n} of ${game.maxGames}`],['Price',`${game.prices?.games||35} AED`],['Hosts',game.hosts||'–'],['Notes for players',game.notes||'–']].map(([k,v])=>(
                      <div key={k} style={{display:'flex',justifyContent:'space-between',gap:12,fontSize:16,padding:'12px 0',borderBottom:'.5px solid #e5e5ea'}}><span style={{color:'#6e6e73'}}>{k}</span><span style={{textAlign:'right'}}>{v}</span></div>
                    ))}
                  </div>
                  {tabsFor.includes('setup')&&(
                    <>
                      <button className="btn-primary" onClick={()=>{setDraft({...game});setEditId(game.id);goSection('setup');}}>Edit session</button>
                      <button className="btn-danger" style={{width:'100%',marginTop:10,minHeight:52}} onClick={async()=>{await doClose(game.id);}}>Close sign-ups</button>
                    </>
                  )}
                  {tabsFor.includes('money')&&(
                    <>
                      <button className="btn-outline" style={{width:'100%',marginTop:10,minHeight:52,color:'#e5383b'}} onClick={()=>doCancel(game)}>Cancel this session</button>
                      <div style={{fontSize:13,color:'#8e8e93',textAlign:'center',marginTop:6}}>Cancelled sessions don't count in the money.</div>
                    </>
                  )}
                </div>
              );
            })()}
            {av==='kids'&&tabsFor.includes('kids')&&<KidsAdmin role={me.role}/>}
            {av==='players'&&tabsFor.includes('players')&&(
              <div className="page pad">
                <input className="inp" placeholder="Search players" value={plSearch} onChange={e=>setPlSearch(e.target.value)} style={{marginBottom:12}}/>
                {players.filter(p=>!plSearch.trim()||p.name.toLowerCase().includes(plSearch.trim().toLowerCase()))
                  .sort((a,b)=>a.name.localeCompare(b.name)).map(p=>(
                  <div key={p.name} className="gn-row">
                    <button className="gn-top" style={{width:'100%',border:'none',background:'none',textAlign:'left'}} onClick={()=>setPlOpen(o=>o===p.name?null:p.name)}>
                      <span className="tp-r" style={{width:34,height:34,fontSize:15,borderRadius:10,background:p.rating?'#0d1b5e':'#c7c7cc'}}>{p.rating||'–'}</span>
                      <span className="gn-info">
                        <span className="gn-name" style={{display:'block'}}>{p.name}</span>
                        <span className="gn-sub" style={{display:'block'}}>{[LEVEL_MAP[p.rating]||'Not rated', p.attack?`Attack ${p.attack}`:'', p.receive?`Receive ${p.receive}`:'', p.setter==='Setter'?'Setter':''].filter(Boolean).join(' · ')}</span>
                      </span>
                      <span style={{color:'#c7c7cc',transform:plOpen===p.name?'rotate(90deg)':'none',transition:'transform .15s'}}><Icon n="chevron" size={18}/></span>
                    </button>
                    {plOpen===p.name&&<RatePanel s={{name:p.name,rating:p.rating}} histDate="players"/>}
                  </div>
                ))}
                {players.length===0&&<div className="alert-info">No players yet. Players are added when they first sign up.</div>}
              </div>
            )}
            <div className="atabs">
              {tabsFor.includes('setup')&&<button className={`atb${av==='setup'?' on':''}`}   onClick={()=>setAv('setup')}>Setup</button>}
              {tabsFor.includes('night')&&<button className={`atb${av==='night'?' on':''}`}   onClick={()=>setAv('night')}>On Night</button>}
              {tabsFor.includes('teams')&&<button className={`atb${av==='teams'?' on':''}`}   onClick={()=>setAv('teams')}>Teams</button>}
              {tabsFor.includes('history')&&<button className={`atb${av==='history'?' on':''}`} onClick={()=>{setAv('history');if(!histSearched)loadHist();}}>History</button>}
              {tabsFor.includes('ladies')&&<button className={`atb${av==='ladies'?' on':''}`}  onClick={()=>setAv('ladies')}>Ladies</button>}
              {tabsFor.includes('money')&&<button className={`atb${av==='money'?' on':''}`}  onClick={()=>setAv('money')}>Money</button>}
              {tabsFor.includes('team')&&<button className={`atb${av==='team'?' on':''}`}  onClick={()=>setAv('team')}>Logins</button>}
            </div>

            {/* ── LADIES TRAINING ── */}
            {av==='ladies'&&tabsFor.includes('ladies')&&<LadiesAdmin role={me.role}/>}

            {/* ── SOCIAL GAME STATS ── */}
            {av==='sstats'&&tabsFor.includes('sstats')&&<StatsAdmin role={me.role} group="social"/>}
            {av==='packs'&&tabsFor.includes('packs')&&<GamePacks players={players}/>}

            {/* ── MONEY (admin) ── */}
            {av==='money'&&tabsFor.includes('money')&&<MoneyAdmin readOnly={!String(me.role||'').split(',').includes('admin')}/>}
            {av==='schools'&&tabsFor.includes('schools')&&<SchoolsAdmin/>}
            {av==='todo'&&tabsFor.includes('todo')&&<TodoAdmin/>}

            {/* ── LOGINS & ACTIVITY (admin) ── */}
            {av==='team'&&tabsFor.includes('team')&&<TeamAdmin me={me}/>}

            {/* ── SETUP ── */}
            {av==='setup'&&tabsFor.includes('setup')&&(
              <div className="pad page">
                {false&&sessions.length>0&&(
                  <>
                    <div className="sec sec-line" style={{marginTop:4}}>Open sessions</div>
                    {sessions.map(s=>(
                      <div key={s.id} className="card">
                        <div style={{fontSize:15,fontWeight:700,color:'#1c1c1e',marginBottom:3}}>{s.title}</div>
                        <div style={{fontSize:14,color:'#6e6e73',marginBottom:10}}>{fmtLong(s.date)} · {s.location}</div>
                        <div style={{fontSize:14,color:'#6e6e73',marginBottom:10}}>{s.maxGames} spots · {s.prices.games||35} AED · Hosts: {s.hosts}</div>
                        <div style={{display:'flex',gap:8}}>
                          <button className="btn-outline" onClick={()=>{setDraft({...s});setEditId(s.id);}}>Edit</button>
                          <button className="btn-danger" onClick={()=>doClose(s.id)}>Close</button>
                        </div>
                      </div>
                    ))}
                  </>
                )}

                
                <div className="fl"><label>Title</label>
                  <input className="inp" value={draft.title} onChange={e=>setDraft(p=>({...p,title:e.target.value}))}/>
                </div>
                <div className="row2">
                  <div className="fl"><label>Date</label>
                    <input className="inp" type="date" value={draft.date} onChange={e=>setDraft(p=>({...p,date:e.target.value}))}/>
                  </div>
                  <div className="fl"><label>Time</label>
                    <input className="inp" value={draft.time} onChange={e=>setDraft(p=>({...p,time:e.target.value}))}/>
                  </div>
                </div>
                <div className="fl"><label>Location</label>
                  <input className="inp" value={draft.location} onChange={e=>setDraft(p=>({...p,location:e.target.value}))}/>
                </div>
                <div className="fl"><label>Google Maps link (optional)</label>
                  <input className="inp" placeholder="https://maps.app.goo.gl/…" value={draft.mapUrl} onChange={e=>setDraft(p=>({...p,mapUrl:e.target.value}))}/>
                </div>
                <div className="fl"><label>Hosts</label>
                  <input className="inp" value={draft.hosts} onChange={e=>setDraft(p=>({...p,hosts:e.target.value}))}/>
                </div>
                <div className="tog-row">
                  <label className={`tog${draft.offerTraining?' on':''}`}>
                    <input type="checkbox" checked={draft.offerTraining} onChange={e=>setDraft(p=>({...p,offerTraining:e.target.checked}))} style={{accentColor:'#0d1b5e'}}/>
                    <span>Training</span>
                  </label>
                  <label className={`tog${draft.offerBoth?' on':''}`}>
                    <input type="checkbox" checked={draft.offerBoth} onChange={e=>setDraft(p=>({...p,offerBoth:e.target.checked}))} style={{accentColor:'#0d1b5e'}}/>
                    <span>Training + Games</span>
                  </label>
                </div>
                <p style={{fontSize:13,color:'#8e8e93',marginBottom:14}}>Games Only is always available.</p>
                <div className="row2">
                  <div className="fl"><label>Max players</label>
                    <input className="inp" type="number" value={draft.maxGames} onChange={e=>setDraft(p=>({...p,maxGames:parseInt(e.target.value)||0}))}/>
                  </div>
                  <div className="fl"><label>Price (AED)</label>
                    <input className="inp" type="number" value={draft.prices.games} onChange={e=>setDraft(p=>({...p,prices:{...p.prices,games:parseInt(e.target.value)||0}}))}/>
                  </div>
                </div>
                {draft.offerTraining&&(
                  <div className="row3">
                    <div className="fl"><label>Training (AED)</label>
                      <input className="inp" type="number" value={draft.prices.training} onChange={e=>setDraft(p=>({...p,prices:{...p.prices,training:parseInt(e.target.value)||0}}))}/>
                    </div>
                    {draft.offerBoth&&<div className="fl"><label>Both (AED)</label>
                      <input className="inp" type="number" value={draft.prices.both} onChange={e=>setDraft(p=>({...p,prices:{...p.prices,both:parseInt(e.target.value)||0}}))}/>
                    </div>}
                    <div className="fl"><label>Max training</label>
                      <input className="inp" type="number" value={draft.maxTraining} onChange={e=>setDraft(p=>({...p,maxTraining:parseInt(e.target.value)||0}))}/>
                    </div>
                  </div>
                )}
                <div className="fl"><label>Notes for players</label>
                  <textarea className="inp" rows={2} value={draft.notes} onChange={e=>setDraft(p=>({...p,notes:e.target.value}))}/>
                </div>
                <button className="btn-primary" onClick={doPublish} disabled={saving}>
                  {saving?'Saving…':editId?'Update session':'Publish session'}
                </button>
                {editId&&(
                  <button className="btn-outline" style={{width:'100%',marginTop:10}}
                    onClick={()=>{setEditId(null);setDraft({...DEF,id:genId()});}}>
                    Cancel edit
                  </button>
                )}
              </div>
            )}

            {/* ── ON THE NIGHT ── */}
            {(av==='night'||(av==='game'&&gtab==='players'))&&tabsFor.includes('night')&&(
              <div className="pad page">
                {!gnSess?(
                  <>
                    <div className="sec sec-line" style={{marginTop:4}}>Choose a session</div>
                    {sessions.length===0&&(
                      <div className="alert-info">No open sessions. Go to History to edit past sessions.</div>
                    )}
                    {sessions.map(s=>(
                      <div key={s.id} className="card" style={{cursor:'pointer'}} onClick={()=>setGnSess(s)}>
                        <div style={{fontSize:15,fontWeight:700,color:'#1c1c1e',marginBottom:3}}>{s.title}</div>
                        <div style={{fontSize:14,color:'#6e6e73'}}>{fmtLong(s.date)} · {s.location}</div>
                      </div>
                    ))}
                  </>
                ):(
                  <>
                    {av==='game'?(
                      <div style={{display:'flex',justifyContent:'flex-end',margin:'-4px 0 6px'}}>
                        <button className="btn-ghost" onClick={()=>loadGn(gnSess)}><Icon n="refresh" size={17}/>Refresh</button>
                      </div>
                    ):(
                    <div style={{display:'flex',justifyContent:'space-between',alignItems:'center',marginBottom:2}}>
                      <button className="back-btn" style={{marginLeft:-6,marginBottom:0}} onClick={()=>setGnSess(null)}><Icon n="back" size={20}/>Sessions</button>
                      <button className="btn-outline" onClick={()=>loadGn(gnSess)}><Icon n="refresh" size={17}/>Refresh</button>
                    </div>)}
                    {av!=='game'&&<div className="card" style={{marginBottom:14}}>
                      <div style={{fontSize:19,fontWeight:700,color:'#1c1c1e',letterSpacing:'-.01em'}}>{gnSess.title}</div>
                      <div style={{fontSize:15,color:'#6e6e73',marginTop:3}}>{fmtLong(gnSess.date)} · {gnSess.location}</div>
                    </div>}

                    {gnFriends.length>0&&(
                      <div className="card card-teal" style={{marginBottom:12}}>
                        <div style={{fontSize:12,fontWeight:700,color:'#0d9488',textTransform:'uppercase',letterSpacing:1,marginBottom:6}}>Friend Requests</div>
                        {gnFriends.map((f,i)=><div key={i} style={{fontSize:14,color:'#1c1c1e',marginBottom:3}}><strong>{f.name}</strong> → {f.with}</div>)}
                      </div>
                    )}

                    {/* Copy buttons */}
                    <div style={{display:'flex',gap:8,marginBottom:16,flexWrap:'wrap'}}>
                      <button className="copy-btn" onClick={()=>{
                        const main = gnList.filter(s => s.type !== 'Waitlist');
                        const wait = gnList.filter(s => s.type === 'Waitlist');
                        const max  = gnSess.maxGames || 18;
                        const price = gnSess.prices?.games || 35;

                        // Format date: "Monday, 14 September 8-10pm"
                        const d = new Date(gnSess.date + 'T00:00:00');
                        const dateStr = d.toLocaleDateString('en-GB', {weekday:'long', day:'numeric', month:'long'});
                        const rawTime = (gnSess.time || '8:00 PM – 10:00 PM');
                        const timeStr = rawTime
                          .replace(':00', '').replace(':00', '')
                          .replace(' PM', 'pm').replace(' AM', 'am')
                          .replace(' – ', '-').replace(' - ', '-');

                        // Numbered player rows — fill empty spots with blank
                        const playerLines = [];
                        for (let i = 0; i < max; i++) {
                          const p = main[i];
                          playerLines.push((i + 1) + '. ' + (p ? p.name : ''));
                        }

                        // Waitlist — show actual names or 3 blank lines
                        const waitLines = wait.length > 0
                          ? wait.map((p, i) => (i + 1) + '. ' + p.name)
                          : ['1. ', '2. ', '3. '];

                        const mapUrl = gnSess.mapUrl || '';
                        const appUrl = 'https://volleyball-signup.vercel.app/';

                        const lines = [
                          dateStr + ' ' + timeStr,
                          gnSess.location || 'ICS Khalidiya',
                          '',
                          '*' + price + ' AED each*',
                          '',
                          'Hosts: ' + (gnSess.hosts || ''),
                          '',
                          ...playerLines,
                          '',
                          'Waitlist:',
                          ...waitLines,
                          '',
                          'Location:',
                          mapUrl,
                          '',
                          'Sign up here:',
                          appUrl,
                        ];

                        navigator.clipboard.writeText(lines.join('\n'));
                        alert('Copied! (' + main.length + '/' + max + ' players)');
                      }}><Icon n="copy" size={17}/>Copy player list</button>
                      <button className="copy-btn" onClick={()=>{
                        const unpaid=gnList.filter(s=>s.paid==='No'&&s.type!=='Waitlist'&&s.host!=='Yes');
                        const cash=gnList.filter(s=>s.paid==='Cash'&&s.type!=='Waitlist'&&s.host!=='Yes');
                        if(!unpaid.length&&!cash.length){alert('Everyone has paid.');return;}
                        const lines=[];
                        if(cash.length){lines.push('💵 Collect cash on the night:');cash.forEach((s,i)=>lines.push((i+1)+'. '+s.name));lines.push('');}
                        if(unpaid.length){lines.push('✗ Not yet paid:');unpaid.forEach((s,i)=>lines.push((i+1)+'. '+s.name));}
                        navigator.clipboard.writeText(lines.join('\n'));
                        alert('Copied!');
                      }}><Icon n="copy" size={17}/>Copy unpaid</button>
                    </div>

                    {gnList.length===0&&<p style={{color:'#8e8e93',fontSize:14,textAlign:'center',padding:'20px 0'}}>No signups yet.</p>}

                    {['Games Only','Training + Games','Training Only','Waitlist'].map(type=>{
                      const g=gnList.filter(s=>s.type===type);
                      if(!g.length) return null;
                      return(
                        <div key={type}>
                          <div className="sec" style={{marginTop:type==='Games Only'?4:16}}>{type} <span style={{color:'#8e8e93',fontWeight:600}}>({g.length})</span></div>
                          {g.map(s=>{
                            const pl=players.find(p=>p.name.toLowerCase()===s.name.toLowerCase());
                            const isOpen=gnExp===s.name;
                            return(
                              <div key={s.name} className="gn-row">
                                <div className="gn-top">
                                  <div className="gn-info" onClick={()=>setGnExp(isOpen?null:s.name)} style={{cursor:'pointer'}}>
                                    <div className="gn-name">{s.name}</div>
                                    <div className="gn-sub">R:{pl?.rating||'—'} · {LEVEL_MAP[pl?.rating]||'Unrated'}{pl?.setter==='Setter'?' · Setter':''}</div>
                                    {(()=>{const ns=gnNoShows[s.name.toLowerCase()];if(!ns||!ns.length||s.host==='Yes')return null;
                                      const ok=s.paid==='Yes';
                                      return <div style={{marginTop:6}}><span style={{display:'inline-block',fontSize:12,fontWeight:700,padding:'3px 10px',borderRadius:20,
                                        background:ok?'#f0fdf4':'#fff1f2',color:ok?'#1f9d55':'#e5383b',border:`1px solid ${ok?'#bbf7d0':'#fecdd3'}`}}>
                                        {ok?'Missed a game · paid':'Missed a game · pay first'}</span>
                                        <div className="gn-sub" style={{marginTop:3}}>No-show {ns.map(d=>{const [y,m,dd]=d.split('-');return `${Number(dd)} ${['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec'][Number(m)-1]}`;}).join(', ')}</div></div>;})()}
                                  </div>
                                  {s.type==='Waitlist'?(
                                    <button
                                      onClick={e=>{e.stopPropagation();promotePlayer(s.name);}}
                                      style={{fontSize:12,fontWeight:700,padding:'5px 10px',borderRadius:20,border:'1.5px solid #bbf7d0',background:'#f0fdf4',color:'#1f9d55',whiteSpace:'nowrap',flexShrink:0,cursor:'pointer'}}>
                                      {gnBusy[`${s.name}_promote`]?'…':<><Icon n="arrowUp" size={16} stroke={2.2}/>Promote</>}
                                    </button>
                                  ):(
                                    <>
                                      <button className={`tog-btn ${s.paid==='Yes'?'yes':s.paid==='Cash'?'cash':'no'}`}
                                        onClick={e=>{e.stopPropagation();const next=s.paid==='No'?'Cash':s.paid==='Cash'?'Yes':'No';gnToggle(s.name,'paid',next);}}>
                                        {gnBusy[`${s.name}_paid`]?'…':s.paid==='Yes'?'Paid':s.paid==='Cash'?'Cash':'Unpaid'}
                                      </button>
                                      <button className={`tog-btn ${s.attended==='Yes'?'yes':'no'}`}
                                        onClick={e=>{e.stopPropagation();gnToggle(s.name,'attended',s.attended==='Yes'?'No':'Yes');}}>
                                        {gnBusy[`${s.name}_attended`]?'…':s.attended==='Yes'?'Here':'Absent'}
                                      </button>
                                    </>
                                  )}
                                  <button onClick={e=>{e.stopPropagation();setGnExp(isOpen?null:s.name);}} style={{background:'none',border:'none',color:'#8e8e93',fontSize:14,marginLeft:4,padding:4}}>
                                    {isOpen?'▲':'▼'}
                                  </button>
                                </div>
                                {isOpen&&<RatePanel s={s}/>}
                              </div>
                            );
                          })}
                        </div>
                      );
                    })}

                    <div className="total-bar">
                      <span style={{fontSize:14,color:'#8e8e93',fontWeight:600}}>Expected total</span>
                      <span style={{fontSize:18,fontWeight:700,color:'#00d4c8'}}>
                        {gnList.filter(s=>s.type!=='Waitlist'&&s.host!=='Yes').reduce((a,s)=>a+(parseFloat(s.amount)||0),0)} AED
                      </span>
                    </div>

                    <GroupPhoto/>

                    {/* Admin who list with remove */}
                    <div className="sec sec-line" style={{marginTop:20}}>Full List</div>
                    <WhoList session={gnSess} list={gnList} isAdmin={true}/>
                  </>
                )}
              </div>
            )}

            {/* ── TEAMS ── */}
            {(av==='teams'||(av==='game'&&gtab==='teams'))&&tabsFor.includes('teams')&&(
              <div className="pad page">
                {!tmSess?(
                  <>
                    <div className="sec sec-line" style={{marginTop:4}}>Choose a session</div>
                    {sessions.length===0&&<div className="alert-info">No open sessions.</div>}
                    {sessions.map(s=>(
                      <div key={s.id} className="card" style={{cursor:'pointer'}} onClick={()=>{setTmForcePool(false);setTmSess(s);}}>
                        <div style={{fontSize:15,fontWeight:700,color:'#1c1c1e',marginBottom:3}}>{s.title}</div>
                        <div style={{fontSize:14,color:'#6e6e73'}}>{fmtLong(s.date)} · {s.location}</div>
                      </div>
                    ))}
                  </>
                ):(
                  <>
                    {av==='game'?(
                      <div style={{display:'flex',justifyContent:'flex-end',margin:'-4px 0 6px'}}>
                        <button className="btn-ghost" onClick={()=>{setTmForcePool(false);loadTm(tmSess);}}><Icon n="refresh" size={17}/>Refresh</button>
                      </div>
                    ):(
                    <div style={{display:'flex',justifyContent:'space-between',alignItems:'center',marginBottom:2}}>
                      <button className="back-btn" style={{marginLeft:-6,marginBottom:0}} onClick={()=>{setTmForcePool(false);setTmSess(null);}}><Icon n="back" size={20}/>Sessions</button>
                      <button className="btn-outline" onClick={()=>{setTmForcePool(false);loadTm(tmSess);}}><Icon n="refresh" size={17}/>Refresh</button>
                    </div>)}
                    {av!=='game'&&<div className="card" style={{marginBottom:14}}>
                      <div style={{fontSize:19,fontWeight:700,color:'#1c1c1e',letterSpacing:'-.01em'}}>{tmSess.title}</div>
                      <div style={{fontSize:15,color:'#6e6e73',marginTop:3}}>{fmtLong(tmSess.date)} · {tmSess.location}</div>
                    </div>}

                    {tmFriends.length>0&&(
                      <div className="card" style={{borderLeft:'4px solid #7c3aed',marginBottom:12}}>
                        <div style={{fontSize:12,fontWeight:700,color:'#7c3aed',textTransform:'uppercase',letterSpacing:1,marginBottom:6}}>Friend Requests</div>
                        {tmFriends.map((f,i)=><div key={i} style={{fontSize:14,color:'#1c1c1e',marginBottom:3}}><strong>{f.name}</strong> → {f.with}</div>)}
                      </div>
                    )}

                    <div className="sec sec-line" style={{marginTop:4}}>Number of Teams</div>
                    <div className="n-sel">
                      {[3,4,5,6].map(n=>(
                        <button key={n} className={`n-btn${tmCount===n?' on':''}`}
                          onClick={()=>{setTmCount(n);setTmTeams([]);setTmPool(prev=>prev.length?prev:tmPool);}}>
                          {n}
                        </button>
                      ))}
                    </div>

                    <button className="btn-primary btn-teal" style={{marginBottom:tmNote&&tmTeams.length?6:14}} onClick={autoBalance}>
                      <Icon n="shuffle" size={19}/>Auto-balance teams
                    </button>
                    {tmNote&&tmTeams.length>0&&<div className="lsub" style={{textAlign:'center',marginBottom:14}}>{tmNote}</div>}

                    {tmPool.length>0&&(
                      <div className="pool" onDragOver={e=>onDragOver(e,'pool')} onDrop={e=>onDrop(e,'pool')}>
                        <div className="pool-hdr">Unassigned ({tmPool.length})</div>
                        {tmPool.map(p=>(
                          <div key={p.name} className="tp" draggable onDragStart={()=>onDragStart(p,'pool')}>
                            <div className="tp-name">{p.name}</div>
                            {tmPartners(p.name).length>0&&<span className="tp-tag tp-friend">Friend</span>}
                            {p.setter&&<span className="tp-tag tp-setter">Setter</span>}
                            <div className="tp-r">{p.rating||'?'}</div>
                          </div>
                        ))}
                      </div>
                    )}

                    {tmTeams.map(t=>(
                      <div key={t.color} className="team-card" onDragOver={e=>onDragOver(e,t.color)} onDrop={e=>onDrop(e,t.color)}>
                        <div className="team-hdr">
                          <div className="team-nm" style={{color:TEAM_COLOR_HEX[t.color]||'#1c1c1e'}}>
                            {t.color} Team
                          </div>
                          <div style={{display:'flex',gap:6,alignItems:'center'}}>
                            <span className="tstat">avg {teamAvg(t)}</span>
                            <span className="tstat">{t.players.length} players</span>
                          </div>
                        </div>
                        {t.players.map(p=>(
                          <div key={p.name} className="tp" draggable onDragStart={()=>onDragStart(p,t.color)}>
                            <div className="tp-name">{p.name}</div>
                            {tmPartners(p.name).map(b=>{const same=t.players.some(x=>x.name===b);return <span key={b} className="tp-tag tp-friend" style={same?{color:'#1f9d55',background:'#e8f7ee'}:null}>{same?'With':'Wants'} {b.split(' ')[0]}</span>;})}
                            {p.setter&&<span className="tp-tag tp-setter">Setter</span>}
                            <div className="tp-r">{p.rating||'?'}</div>
                          </div>
                        ))}
                        <div className={`drop${tmOver===t.color?' over':''}`}>Drop player here</div>
                      </div>
                    ))}

                    {tmPool.length===0&&tmTeams.length===0&&(
                      <div className="alert-info">No paid players yet. Mark players as Paid on the Players tab first.</div>
                    )}

                    {tmTeams.length>0&&(
                      <div style={{display:'flex',flexDirection:'column',gap:8,marginTop:10}}>
                        {tmSaved&&(
                          <button className="btn-outline" onClick={()=>{setTmForcePool(true);loadFreshPool(tmSess);}}>
                            <Icon n="shuffle" size={18}/>Re-balance or edit teams
                          </button>
                        )}
                        <button className="btn-primary" onClick={saveTm}>
                          {tmSaved?'Teams saved · save again':'Confirm and save teams'}
                        </button>
                        <button className="copy-btn" style={{width:'100%',padding:'11px',textAlign:'center'}} onClick={()=>{
                          const d=new Date(tmSess.date+'T00:00:00');
                          const dateStr=d.toLocaleDateString('en-GB',{weekday:'long',day:'numeric',month:'long'});
                          const teamEmoji={Blue:'🔵',Black:'⚫',White:'⚪',Green:'🟢',Yellow:'🟡',Red:'🔴'};
                          const lines=[`🏐 Teams — ${dateStr}`,''];
                          for(const t of tmTeams){
                            lines.push(`${teamEmoji[t.color]||'▪'} ${t.color} Team`);
                            t.players.forEach((p,i)=>lines.push(`${i+1}. ${p.name}${p.setter?' ⭐':''}`));
                            lines.push('');
                          }
                          navigator.clipboard.writeText(lines.join('\n'));
                          alert('Teams copied!');
                        }}>
                          <Icon n="copy" size={18}/>Copy teams for WhatsApp
                        </button>
                      </div>
                    )}
                  </>
                )}
              </div>
            )}

            {/* ── HISTORY ── */}
            {av==='history'&&tabsFor.includes('history')&&(
              <div className="pad">
                <div className="sec sec-line" style={{marginTop:4}}>Search History</div>
                <div className="fl">
                  <input className="inp" placeholder="Search by player name…" value={histF.name}
                    onChange={e=>setHistF(p=>({...p,name:e.target.value}))}/>
                </div>
                <div className="row2">
                  <div className="fl">
                    <select className="inp" value={histF.paid} onChange={e=>setHistF(p=>({...p,paid:e.target.value}))}>
                      <option value="">Any payment status</option>
                      <option value="Yes">Paid</option>
                      <option value="No">Unpaid</option>
                    </select>
                  </div>
                  <div className="fl">
                    <select className="inp" value={histF.attended} onChange={e=>setHistF(p=>({...p,attended:e.target.value}))}>
                      <option value="">Any attendance</option>
                      <option value="Yes">Attended</option>
                      <option value="No">No-show</option>
                    </select>
                  </div>
                </div>
                <div className="row2">
                  <div className="fl"><label>From</label>
                    <input className="inp" type="date" value={histF.from} onChange={e=>setHistF(p=>({...p,from:e.target.value}))}/>
                  </div>
                  <div className="fl"><label>To</label>
                    <input className="inp" type="date" value={histF.to} onChange={e=>setHistF(p=>({...p,to:e.target.value}))}/>
                  </div>
                </div>
                <button className="btn-primary btn-teal" style={{marginBottom:14}} onClick={loadHist}>
                  Search
                </button>

                <button className="btn-danger" style={{width:'100%',marginBottom:20}} onClick={async()=>{
                  if(!confirm('Archive sessions older than 3 months? They will move to an Archive tab and player session counts will be updated.')) return;
                  const res=await fetch('/api/signup',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({action:'archive'})});
                  const d=await res.json();
                  alert(d.archived>0?`Archived ${d.archived} rows to ${d.archiveName}.`:'Nothing to archive yet.');
                  if(d.archived>0) loadHist();
                }}>
                  <Icon n="archive" size={18}/>Archive sessions older than 3 months
                </button>

                {histLoading&&<p style={{color:'#8e8e93',textAlign:'center',padding:'20px 0'}}>Loading…</p>}

                {!histSel?(
                  histGroups.length===0&&histSearched&&!histLoading
                    ?<div className="alert-info">No sessions found. Try adjusting your filters.</div>
                    :histGroups.map(([date,rows])=>(
                      <div key={date} className="hist-row" onClick={()=>{setHistSel(date);setHistRows(rows);}}>
                        <div className="hist-date">{date}</div>
                        <div className="hist-pills">
                          <span className="hpill">{rows.filter(s=>s.type!=='Waitlist').length} players</span>
                          <span className="hpill">{rows.filter(s=>s.paid==='Yes'&&s.host!=='Yes').length} paid</span>
                          <span className="hpill">{rows.filter(s=>s.attended==='No'&&s.host!=='Yes').length} no-shows</span>
                          <span className="hpill">{rows.filter(s=>s.host!=='Yes'&&s.type!=='Waitlist').reduce((a,s)=>a+(parseFloat(s.amount)||0),0)} AED</span>
                        </div>
                      </div>
                    ))
                ):(
                  <>
                    <div style={{display:'flex',justifyContent:'space-between',alignItems:'center',marginBottom:16}}>
                      <div>
                        <div style={{fontSize:16,fontWeight:700,color:'#1c1c1e'}}>{histSel}</div>
                        <button className="back-btn" onClick={()=>setHistSel(null)}><Icon n="back" size={20}/>All dates</button>
                      </div>
                    </div>
                    {histRows.map((s,i)=>{
                      const pl=players.find(p=>p.name.toLowerCase()===s.name.toLowerCase());
                      const isOpen=gnExp===`hist_${s.name}_${i}`;
                      return(
                        <div key={i} className="gn-row">
                          <div className="gn-top">
                            <div className="gn-info" onClick={()=>setGnExp(isOpen?null:`hist_${s.name}_${i}`)} style={{cursor:'pointer'}}>
                              <div className="gn-name">{s.name}</div>
                              <div className="gn-sub">{s.type} · {s.amount} AED · R:{pl?.rating||s.rating||'—'}</div>
                            </div>
                            <button className={`tog-btn ${s.paid==='Yes'?'yes':s.paid==='Cash'?'cash':'no'}`}
                              onClick={async()=>{
                                const v=s.paid==='No'?'Cash':s.paid==='Cash'?'Yes':'No';
                                const r=await fetch('/api/signup',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({action:'update_signup',date:histSel,name:s.name,type:s.type,field:'paid',value:v})});
                                const d=await r.json().catch(()=>({}));
                                if(!r.ok||d.error){alert(d.error||'That didn\'t save. Please try again.');return;}
                                setHistRows(prev=>prev.map(r=>r.name===s.name&&r.type===s.type?{...r,paid:v}:r));
                                setHistGroups(prev=>prev.map(([dt,rows])=>dt===histSel?[dt,rows.map(r=>r.name===s.name&&r.type===s.type?{...r,paid:v}:r)]:[dt,rows]));
                              }}>
                              {s.paid==='Yes'?'Paid':s.paid==='Cash'?'Cash':'Unpaid'}
                            </button>
                            <button className={`tog-btn ${s.attended==='Yes'?'yes':'no'}`}
                              onClick={async()=>{
                                const v=s.attended==='Yes'?'No':'Yes';
                                const r=await fetch('/api/signup',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({action:'update_signup',date:histSel,name:s.name,type:s.type,field:'attended',value:v})});
                                const d=await r.json().catch(()=>({}));
                                if(!r.ok||d.error){alert(d.error||'That didn\'t save. Please try again.');return;}
                                setHistRows(prev=>prev.map(r=>r.name===s.name&&r.type===s.type?{...r,attended:v}:r));
                                setHistGroups(prev=>prev.map(([dt,rows])=>dt===histSel?[dt,rows.map(r=>r.name===s.name&&r.type===s.type?{...r,attended:v}:r)]:[dt,rows]));
                              }}>
                              {s.attended==='Yes'?'Here':'No-show'}
                            </button>
                            <button onClick={()=>setGnExp(isOpen?null:`hist_${s.name}_${i}`)} style={{background:'none',border:'none',color:'#8e8e93',fontSize:14,marginLeft:4,padding:4}}>
                              {isOpen?'▲':'▼'}
                            </button>
                          </div>
                          {isOpen&&<RatePanel s={s} histDate={histSel}/>}
                        </div>
                      );
                    })}
                    {histRows.length===0&&<div className="alert-info">No players found for this session.</div>}
                  </>
                )}
              </div>
            )}
          </>
        )
      )}
    </div>
  );
}
