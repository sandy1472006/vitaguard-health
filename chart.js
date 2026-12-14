const {replay,scenarios}=require('./engine');
const frames=replay(scenarios.drift);
const points=k=>frames.map((f,i)=>[105+i*92,325-f[k]*22].join(',')).join(' ');
console.log(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1200 420" width="1200" height="420">
<rect width="1200" height="420" rx="24" fill="#071c29"/>
<g font-family="Arial,sans-serif" fill="#f0fafb">
<text x="64" y="60" fill="#68efc9" font-size="19" letter-spacing="3">TEAM VITAGUARD   /   TECHFIESTA ’27   /   HC-03</text>
<text x="60" y="130" font-weight="bold" font-size="59">VitaGuard Health</text>
<text x="64" y="177" font-size="25" fill="#b4cfdb">Remote patient monitoring and early warning</text>
<rect x="657" y="197" width="465" height="148" fill="#143545" rx="10"/>
<text x="677" y="231" font-size="19" fill="#ffce84">Learning paused</text>
<path stroke="#648595" stroke-dasharray="6 5" d="M70 325H1140"/>
<polyline fill="none" stroke="#ffce84" stroke-width="5" points="${points('baseline')}"/>
<polyline fill="none" stroke="#68efc9" stroke-width="5" points="${points('value')}"/>
${frames.map((f,i)=>`<circle cx="${105+i*92}" cy="${325-f.value*22}" r="7" fill="#68efc9"/>`).join('')}
<g font-size="20"><text x="64" y="385" fill="#68efc9">● Synthetic signal</text><text x="275" y="385" fill="#ffce84">● Adaptive baseline</text><text x="865" y="385">12 samples  /  gradual drift</text></g></g></svg>`);
