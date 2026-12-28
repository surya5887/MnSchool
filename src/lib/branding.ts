import type { SchoolSettingsData } from '../services/settingsService';

export const DEFAULT_LOGO_URL = '/images/logo_circular.png?v=4';

const hashShort = (str: string): string => {
  let h = 2166136261;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return (h >>> 0).toString(36);
};

export const applySchoolBranding = (settings?: Partial<SchoolSettingsData> | null) => {
  if (typeof document === 'undefined') return;

  const logoSrc = settings?.logoUrl?.trim() || DEFAULT_LOGO_URL;
  const schoolTitle = settings?.schoolName?.trim() || 'MN Public School';

  // Update all icon links (icon, shortcut icon, apple-touch-icon)
  const iconSelectors = [
    "link[rel='icon']",
    "link[rel='shortcut icon']",
    "link[rel~='icon']",
    "link[rel='apple-touch-icon']",
  ];

  iconSelectors.forEach((selector) => {
    const links = document.querySelectorAll<HTMLLinkElement>(selector);
    links.forEach((link) => {
      link.href = logoSrc;
    });
  });

  if (!document.querySelector("link[rel~='icon']")) {
    const iconLink = document.createElement('link');
    iconLink.rel = 'icon';
    iconLink.type = 'image/png';
    iconLink.href = logoSrc;
    document.head.appendChild(iconLink);
  }

  const ogImage = document.querySelector<HTMLMetaElement>("meta[property='og:image']");
  if (ogImage) ogImage.content = logoSrc;

  const ogTitle = document.querySelector<HTMLMetaElement>("meta[property='og:title']");
  if (ogTitle) ogTitle.content = schoolTitle;

  document.title = schoolTitle;

  // Refresh manifest link version param so Chrome detects branding changes
  const manifestLink = document.querySelector<HTMLLinkElement>("link[rel='manifest']");
  if (manifestLink) {
    const v = hashShort(`${schoolTitle}:${settings?.shortName || ''}:${settings?.logoUrl || ''}`);
    manifestLink.href = `/manifest.json?v=${v}`;
  }
};
