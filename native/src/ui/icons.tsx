/* The web app's inline SVG icons, same paths. */
import Svg, { Circle, Path, Rect } from 'react-native-svg';

type P = { size?: number; color?: string };
const base = (size: number, color: string) => ({
  width: size, height: size, viewBox: '0 0 24 24', fill: 'none', stroke: color,
  strokeWidth: 1.7, strokeLinecap: 'round' as const, strokeLinejoin: 'round' as const,
});

export const IconOptions = ({ size = 16, color = '#EFEAE1' }: P) => (
  <Svg {...base(size, color)}><Path d="M4 7h10M18 7h2M4 17h2M10 17h10" /><Circle cx="16" cy="7" r="2.2" /><Circle cx="8" cy="17" r="2.2" /></Svg>
);
export const IconLamp = ({ size = 19, color = '#EFEAE1' }: P) => (
  <Svg {...base(size, color)}>
    <Path d="M8 3h8l-.6 3.6a2 2 0 01-.6 1.1L13.4 9a2 2 0 00-.6 1.4V20a1 1 0 01-1 1h-.6a1 1 0 01-1-1v-9.6A2 2 0 009.6 9L8.2 7.7a2 2 0 01-.6-1.1L7 3z" />
    <Path d="M6.6 6.6h10.8" />
  </Svg>
);
export const IconFreeze = ({ size = 20, color = '#EFEAE1' }: P) => (
  <Svg {...base(size, color)}><Path d="M12 3v18M4.2 7.5l15.6 9M19.8 7.5l-15.6 9" /></Svg>
);
export const IconBurst = ({ size = 20, color = '#EFEAE1' }: P) => (
  <Svg {...base(size, color)}><Path d="M13 2L5 13h5l-1 9 8-11h-5l1-9z" /></Svg>
);
export const IconClear = ({ size = 20, color = '#EFEAE1' }: P) => (
  <Svg {...base(size, color)}><Path d="M3 7h18M9 7V5h6v2M6 7l1 13h10l1-13" /></Svg>
);
export const IconGallery = ({ size = 25, color = '#EFEAE1' }: P) => (
  <Svg {...base(size, color)} strokeWidth={1.6}><Rect x="3" y="5" width="18" height="14" rx="2" /><Path d="M3 15l5-4 4 3 3-2 6 4" /><Circle cx="8.5" cy="9.5" r="1.4" /></Svg>
);
export const IconCamera = ({ size = 25, color = '#EFEAE1' }: P) => (
  <Svg {...base(size, color)} strokeWidth={1.6}>
    <Path d="M5 8h3l1.2-2h5.6L16 8h3a1 1 0 011 1v9a1 1 0 01-1 1H5a1 1 0 01-1-1V9a1 1 0 011-1z" /><Circle cx="12" cy="13.5" r="3.4" />
  </Svg>
);
