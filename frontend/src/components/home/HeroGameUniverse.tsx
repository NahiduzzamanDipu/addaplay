import React from 'react';

type HeroGameUniverseProps = { label: string };

/** A lightweight, transparent SVG still life of AddaPlay's games. */
export const HeroGameUniverse: React.FC<HeroGameUniverseProps> = ({ label }) => (
  <svg
    className="hero-game-universe"
    viewBox="0 0 640 500"
    role="img"
    aria-label={label}
    xmlns="http://www.w3.org/2000/svg"
  >
    <defs>
      <radialGradient id="universe-glow"><stop stopColor="#fff"/><stop offset=".56" stopColor="#F1EEFF" stopOpacity=".72"/><stop offset="1" stopColor="#EFF4FF" stopOpacity="0"/></radialGradient>
      <linearGradient id="dice-top" x1=".08" y1="0" x2=".9" y2="1"><stop stopColor="#fff"/><stop offset=".55" stopColor="#F8F7FF"/><stop offset="1" stopColor="#DFE5FF"/></linearGradient>
      <linearGradient id="dice-front" x1="0" y1="0" x2="1" y2="1"><stop stopColor="#fff"/><stop offset="1" stopColor="#DFE4F6"/></linearGradient>
      <linearGradient id="dice-side" x1="0" y1="0" x2=".8" y2="1"><stop stopColor="#E0E6FA"/><stop offset="1" stopColor="#BCC9EC"/></linearGradient>
      <linearGradient id="card-red" x1="0" y1="0" x2="1" y2="1"><stop stopColor="#FF816C"/><stop offset="1" stopColor="#E94F62"/></linearGradient>
      <linearGradient id="card-blue" x1="0" y1="0" x2="1" y2="1"><stop stopColor="#71B8FF"/><stop offset="1" stopColor="#4778F5"/></linearGradient>
      <linearGradient id="card-green" x1="0" y1="0" x2="1" y2="1"><stop stopColor="#66D8B9"/><stop offset="1" stopColor="#19A985"/></linearGradient>
      <linearGradient id="card-yellow" x1="0" y1="0" x2="1" y2="1"><stop stopColor="#FFE184"/><stop offset="1" stopColor="#F3B93D"/></linearGradient>
      <linearGradient id="chess-pearl" x1=".1" y1="0" x2=".9" y2="1"><stop stopColor="#fff"/><stop offset=".53" stopColor="#F3F0FF"/><stop offset="1" stopColor="#C9C3F1"/></linearGradient>
      <linearGradient id="chess-violet" x1="0" y1="0" x2="1" y2="1"><stop stopColor="#8D81F5"/><stop offset="1" stopColor="#5547C7"/></linearGradient>
      <linearGradient id="token-red" x1="0" y1="0" x2="1" y2="1"><stop stopColor="#FFB2A3"/><stop offset=".4" stopColor="#FF715F"/><stop offset="1" stopColor="#D54451"/></linearGradient>
      <linearGradient id="token-green" x1="0" y1="0" x2="1" y2="1"><stop stopColor="#A3F0D7"/><stop offset=".42" stopColor="#41C9A2"/><stop offset="1" stopColor="#138C76"/></linearGradient>
      <linearGradient id="token-blue" x1="0" y1="0" x2="1" y2="1"><stop stopColor="#B8D9FF"/><stop offset=".42" stopColor="#6496F6"/><stop offset="1" stopColor="#4555CF"/></linearGradient>
      <linearGradient id="token-gold" x1="0" y1="0" x2="1" y2="1"><stop stopColor="#FFF0A5"/><stop offset=".42" stopColor="#FFC857"/><stop offset="1" stopColor="#DE8A33"/></linearGradient>
      <linearGradient id="carrom-wood" x1="0" y1="0" x2="1" y2="1"><stop stopColor="#FFFDF8"/><stop offset="1" stopColor="#E8DAC6"/></linearGradient>
      <filter id="object-shadow" x="-50%" y="-50%" width="200%" height="220%"><feDropShadow dx="0" dy="15" stdDeviation="12" floodColor="#495482" floodOpacity=".19"/></filter>
      <filter id="small-shadow" x="-50%" y="-50%" width="200%" height="220%"><feDropShadow dx="0" dy="7" stdDeviation="5" floodColor="#495482" floodOpacity=".18"/></filter>
    </defs>

    {/* Airy lavender and sky light; there is deliberately no panel behind the objects. */}
    <ellipse cx="330" cy="246" rx="266" ry="210" fill="url(#universe-glow)"/>
    <ellipse cx="327" cy="420" rx="218" ry="19" fill="#B9C6EA" opacity=".16"/>
    <path d="M72 280c47-152 180-217 323-161 94 37 151 109 162 199" fill="none" stroke="#C9C9F5" strokeWidth="1.4" strokeDasharray="3 9" opacity=".7"/>
    <circle cx="122" cy="132" r="4" fill="#FFC857"/><circle cx="546" cy="145" r="5" fill="#FF9364"/><circle cx="513" cy="353" r="3.5" fill="#6558E8"/><path d="m86 363 6 12 13 2-10 9 2 13-11-6-11 6 2-13-10-9 13-2z" fill="#fff" stroke="#D7D4FA" strokeWidth="2"/>

    {/* Ludo die: three visible faces, beveled highlights and raised pips. */}
    <g className="universe-float universe-float-dice" transform="translate(146 198) rotate(-8 82 90)" filter="url(#object-shadow)" data-game-piece="ludo-die">
      <path d="m14 44 82-34 91 36-84 39z" fill="url(#dice-top)" stroke="#D7DEF3" strokeWidth="2"/>
      <path d="m14 44 89 41v105l-89-45z" fill="url(#dice-front)" stroke="#D7DEF3" strokeWidth="2"/>
      <path d="m103 85 84-39v104l-84 40z" fill="url(#dice-side)" stroke="#C7D0EB" strokeWidth="2"/>
      <path d="m25 49 72-29m-68 42 68 31" fill="none" stroke="#fff" strokeWidth="3" opacity=".8"/>
      <g fill="#6558E8"><circle cx="55" cy="53" r="6"/><circle cx="80" cy="44" r="6"/><circle cx="87" cy="64" r="6"/><circle cx="48" cy="37" r="5"/></g>
      <g fill="#4778F5"><circle cx="40" cy="81" r="6"/><circle cx="76" cy="97" r="6"/><circle cx="40" cy="116" r="6"/><circle cx="76" cy="132" r="6"/><circle cx="40" cy="151" r="6"/></g>
      <g fill="#6558E8"><circle cx="127" cy="91" r="5.5"/><circle cx="163" cy="74" r="5.5"/><circle cx="145" cy="122" r="5.5"/><circle cx="127" cy="145" r="5.5"/><circle cx="163" cy="128" r="5.5"/></g>
    </g>

    {/* Chess king and knight, modeled as small glossy pieces rather than interface tiles. */}
    <g className="universe-float universe-float-king" transform="translate(335 69) rotate(7 55 91)" filter="url(#object-shadow)" data-game-piece="chess-king">
      <ellipse cx="55" cy="169" rx="48" ry="10" fill="#9591C6" opacity=".2"/>
      <path d="M20 143c5-9 13-14 19-18-5-10-10-20-12-33l-8-37 24 18 12-39 14 39 24-18-8 37c-2 13-7 23-12 33 7 4 14 9 19 18l12 18H9z" fill="url(#chess-pearl)" stroke="#AFA9E0" strokeWidth="2"/>
      <path d="M22 157h66l13 13H9z" fill="url(#chess-violet)"/><path d="M30 143h50" stroke="#fff" strokeWidth="3" strokeLinecap="round" opacity=".9"/>
      <path d="M45 53h20m-10-19v22m-8-10h16" stroke="#fff" strokeWidth="5" strokeLinecap="round"/>
      <path d="M30 133c7-26 13-40 25-51 12 11 18 25 25 51" fill="none" stroke="#B7B1E8" strokeWidth="2"/>
    </g>
    <g className="universe-float universe-float-knight" transform="translate(81 108) rotate(-10 43 51)" filter="url(#small-shadow)" data-game-piece="chess-knight">
      <path d="M13 95h64l8 11H8z" fill="url(#chess-violet)"/><path d="M22 91c8-11 9-23 3-34L18 40l9 3-3-17 13 9-1-20 16 17 19-7-8 20c13 9 16 26 10 46z" fill="url(#chess-pearl)" stroke="#AFA9E0" strokeWidth="2"/>
      <path d="m36 33 11 7-8 7 15-3-4 13-16-7-9-12z" fill="#8D81F5"/><circle cx="57" cy="47" r="3.5" fill="#6558E8"/><path d="M22 67c13 3 25 1 38-7" fill="none" stroke="#fff" strokeWidth="3" strokeLinecap="round"/>
    </g>

    {/* Four playing cards, individually angled so they read as loose objects in space. */}
    <g className="universe-float universe-float-cards" filter="url(#object-shadow)" data-game-piece="color-cards">
      <g transform="translate(432 146) rotate(15 55 83)"><rect x="7" y="8" width="104" height="160" rx="16" fill="#fff"/><rect x="14" y="15" width="90" height="146" rx="12" fill="url(#card-red)"/><ellipse cx="59" cy="88" rx="32" ry="49" fill="#fff" transform="rotate(-28 59 88)"/><text x="59" y="105" textAnchor="middle" fontSize="43" fontWeight="900" fontFamily="Arial,sans-serif" fill="#E94F62">7</text><text x="28" y="44" fontSize="18" fontWeight="900" fill="#fff">7</text><circle cx="87" cy="133" r="6" fill="#FFC857"/></g>
      <g transform="translate(482 207) rotate(23 48 70)"><rect x="0" y="0" width="93" height="142" rx="15" fill="#fff"/><rect x="7" y="7" width="79" height="128" rx="11" fill="url(#card-blue)"/><ellipse cx="46" cy="72" rx="28" ry="42" fill="#fff" transform="rotate(-28 46 72)"/><text x="46" y="86" textAnchor="middle" fontSize="37" fontWeight="900" fontFamily="Arial,sans-serif" fill="#4778F5">2</text><text x="19" y="34" fontSize="16" fontWeight="900" fill="#fff">2</text></g>
      <g transform="translate(396 222) rotate(7 37 54)"><rect x="0" y="0" width="76" height="114" rx="13" fill="#fff"/><rect x="6" y="6" width="64" height="102" rx="9" fill="url(#card-green)"/><ellipse cx="38" cy="56" rx="23" ry="34" fill="#fff" transform="rotate(-28 38 56)"/><path d="M28 55h21m-18-8c0-7 13-8 13-1s-13 5-13 12 13 6 13-1" fill="none" stroke="#19A985" strokeWidth="4" strokeLinecap="round"/></g>
      <g transform="translate(462 104) rotate(4 24 35)"><rect width="49" height="75" rx="10" fill="#fff"/><rect x="5" y="5" width="39" height="65" rx="7" fill="url(#card-yellow)"/><circle cx="24" cy="37" r="13" fill="#fff"/><path d="M17 37h14" stroke="#DE8A33" strokeWidth="4" strokeLinecap="round"/></g>
    </g>

    {/* Carrom coins and striker: pearl edges and colored inset rings. */}
    <g className="universe-float universe-float-carrom" transform="translate(379 355) rotate(-9 91 40)" filter="url(#small-shadow)" data-game-piece="carrom-coins">
      <ellipse cx="93" cy="71" rx="98" ry="14" fill="#9BA8CC" opacity=".18"/>
      <g><ellipse cx="40" cy="47" rx="25" ry="13" fill="#D6C6AA"/><ellipse cx="40" cy="42" rx="25" ry="13" fill="url(#carrom-wood)" stroke="#D9CBB7" strokeWidth="2"/><ellipse cx="40" cy="42" rx="12" ry="6" fill="#FF9364"/><ellipse cx="40" cy="42" rx="5" ry="2.5" fill="#fff"/></g>
      <g><ellipse cx="92" cy="39" rx="22" ry="11" fill="#D6C6AA"/><ellipse cx="92" cy="34" rx="22" ry="11" fill="#6558E8" stroke="#fff" strokeWidth="3"/><ellipse cx="92" cy="34" rx="9" ry="4.5" fill="#F2F0FF"/></g>
      <g><ellipse cx="136" cy="52" rx="19" ry="10" fill="#D6C6AA"/><ellipse cx="136" cy="47" rx="19" ry="10" fill="url(#card-yellow)" stroke="#fff" strokeWidth="3"/><ellipse cx="136" cy="47" rx="7" ry="3.5" fill="#fff"/></g>
      <g><ellipse cx="67" cy="69" rx="17" ry="9" fill="#D6C6AA"/><ellipse cx="67" cy="64" rx="17" ry="9" fill="#E84D61" stroke="#fff" strokeWidth="3"/><ellipse cx="67" cy="64" rx="6" ry="3" fill="#fff"/></g>
    </g>

    {/* Ludo tokens, each with a beveled base, glossy crown and tiny highlight. */}
    <g className="universe-float universe-float-token token-red" transform="translate(133 358) rotate(-9 28 34)" filter="url(#small-shadow)" data-game-piece="ludo-red-token"><ellipse cx="27" cy="61" rx="27" ry="8" fill="#9E5E78" opacity=".18"/><path d="M7 43a20 9 0 0 0 40 0v10a20 9 0 0 1-40 0z" fill="#CC4652"/><ellipse cx="27" cy="43" rx="20" ry="9" fill="url(#token-red)"/><circle cx="27" cy="25" r="17" fill="url(#token-red)" stroke="#fff" strokeOpacity=".8" strokeWidth="2"/><ellipse cx="21" cy="18" rx="6" ry="3" fill="#fff" opacity=".8"/></g>
    <g className="universe-float universe-float-token token-green" transform="translate(273 386) rotate(7 25 30)" filter="url(#small-shadow)" data-game-piece="ludo-green-token"><ellipse cx="25" cy="54" rx="24" ry="7" fill="#4E9C86" opacity=".18"/><path d="M7 39a18 8 0 0 0 36 0v9a18 8 0 0 1-36 0z" fill="#168F79"/><ellipse cx="25" cy="39" rx="18" ry="8" fill="url(#token-green)"/><circle cx="25" cy="23" r="15" fill="url(#token-green)" stroke="#fff" strokeOpacity=".8" strokeWidth="2"/><ellipse cx="20" cy="17" rx="5" ry="2.5" fill="#fff" opacity=".8"/></g>
    <g className="universe-float universe-float-token token-blue" transform="translate(540 363) rotate(10 22 27)" filter="url(#small-shadow)" data-game-piece="ludo-blue-token"><ellipse cx="22" cy="49" rx="21" ry="6" fill="#5F6BBA" opacity=".2"/><path d="M6 35a16 7 0 0 0 32 0v8a16 7 0 0 1-32 0z" fill="#4A55C1"/><ellipse cx="22" cy="35" rx="16" ry="7" fill="url(#token-blue)"/><circle cx="22" cy="21" r="13" fill="url(#token-blue)" stroke="#fff" strokeOpacity=".8" strokeWidth="2"/><ellipse cx="18" cy="16" rx="4" ry="2" fill="#fff" opacity=".8"/></g>
    <g className="universe-float universe-float-token token-gold" transform="translate(91 275) rotate(8 19 23)" filter="url(#small-shadow)" data-game-piece="ludo-yellow-token"><ellipse cx="19" cy="42" rx="18" ry="6" fill="#B99056" opacity=".18"/><path d="M5 30a14 6 0 0 0 28 0v7a14 6 0 0 1-28 0z" fill="#D89334"/><ellipse cx="19" cy="30" rx="14" ry="6" fill="url(#token-gold)"/><circle cx="19" cy="18" r="11" fill="url(#token-gold)" stroke="#fff" strokeOpacity=".8" strokeWidth="2"/><ellipse cx="16" cy="14" rx="3.5" ry="2" fill="#fff" opacity=".8"/></g>

    {/* A few orbiting sparks add depth without turning the art into a dashboard. */}
    <g className="universe-float universe-float-spark" fill="#fff" stroke="#C9C5F2" strokeWidth="2"><path d="m321 270 5 10 11 2-8 7 2 11-10-5-10 5 2-11-8-7 11-2z"/><circle cx="276" cy="116" r="7"/><circle cx="583" cy="294" r="5"/></g>
  </svg>
);
