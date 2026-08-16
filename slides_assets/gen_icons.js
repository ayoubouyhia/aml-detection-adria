const React = require('react');
const ReactDOMServer = require('react-dom/server');
const sharp = require('sharp');
const Fi = require('react-icons/fi');

const NAVY = '#1E2761';
const WHITE = '#FFFFFF';
const ORANGE = '#EB6834';
const ICE = '#CADCFC';

const icons = [
  { name: 'shield', Icon: Fi.FiShield, color: WHITE },
  { name: 'database', Icon: Fi.FiDatabase, color: NAVY },
  { name: 'sliders', Icon: Fi.FiSliders, color: NAVY },
  { name: 'checksquare', Icon: Fi.FiCheckSquare, color: NAVY },
  { name: 'cpu', Icon: Fi.FiCpu, color: NAVY },
  { name: 'alerttriangle', Icon: Fi.FiAlertTriangle, color: NAVY },
  { name: 'target', Icon: Fi.FiTarget, color: NAVY },
  { name: 'xcircle', Icon: Fi.FiXCircle, color: NAVY },
  { name: 'checkcircle', Icon: Fi.FiCheckCircle, color: ORANGE },
  { name: 'clock', Icon: Fi.FiClock, color: NAVY },
  { name: 'alertcircle', Icon: Fi.FiAlertCircle, color: NAVY },
  { name: 'trendingup', Icon: Fi.FiTrendingUp, color: WHITE },
  { name: 'users', Icon: Fi.FiUsers, color: NAVY },
  { name: 'briefcase', Icon: Fi.FiBriefcase, color: WHITE },
];

(async () => {
  for (const { name, Icon, color } of icons) {
    const svg = ReactDOMServer.renderToStaticMarkup(
      React.createElement(Icon, { size: 256, color, strokeWidth: 1.6 })
    );
    await sharp(Buffer.from(svg)).png().toFile(`${name}.png`);
  }
  console.log('icons generated:', icons.map(i => i.name).join(', '));
})();
