import { createManaViteConfig } from '@manacommunityapp/config';
import type { Plugin } from 'vite';

const allowVideo = (policy: string) =>
  policy.replace('object-src', 'frame-src https://www.youtube.com https://www.youtube-nocookie.com https://player.twitch.tv; object-src');

/** The shared config's page policy allows no frames, so live video needs adding to it as well as to nginx. */
const liveVideoPolicy: Plugin = {
  name: 'live-video-policy',
  configResolved(config) {
    for (const headers of [config.server.headers, config.preview.headers]) {
      const policy = headers?.['Content-Security-Policy'];
      if (headers && typeof policy === 'string') headers['Content-Security-Policy'] = allowVideo(policy);
    }
  },
  transformIndexHtml: { order: 'post', handler: allowVideo },
};

export default createManaViteConfig({ portal: 'community-admin', plugins: [liveVideoPolicy] });

