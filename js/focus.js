export const FOCUS_ID = 'focus';
export const FOCUS_WALLPAPER = 'blue-hour-field';

const entertainment = /(?:^|\.)(?:youtube\.com|youtu\.be|netflix\.com|primevideo\.com|spotify\.com|hotstar\.com|twitch\.tv|disneyplus\.com|hulu\.com|tiktok\.com|max\.com)$/i;

export function focusApps(apps) {
  return apps.filter(({ url }) => {
    try { return !entertainment.test(new URL(url).hostname); }
    catch { return true; }
  });
}

export function focusWidget(pomodoro) {
  return {
    ...pomodoro,
    name: 'Focus task',
    description: 'Keep one task and a Pomodoro timer in view.',
    size: '4x2',
    sizes: ['4x2', '4x4'],
    create: () => ({ ...pomodoro.create(), showDots: false, goal: 0 }),
  };
}
