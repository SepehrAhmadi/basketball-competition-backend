// src/config/upload.config.ts
export default {
  avatar: {
    maxSizeMb: 2,
    allowedMimeTypes: ["image/png", "image/jpeg", "image/webp"],
  },
  organizationLogo: {
    maxSizeMb: 2,
    allowedMimeTypes: ["image/png", "image/jpeg", "image/webp"],
  },
  teamLogo: {
    maxSizeMb: 2,
    allowedMimeTypes: ["image/png", "image/jpeg", "image/webp"],
  },
  leagueSeriesLogo: {
    maxSizeMb: 2,
    allowedMimeTypes: ["image/png", "image/jpeg"],
  },
  organizerLogo: {
    maxSizeMb: 2,
    allowedMimeTypes: ["image/png", "image/jpeg", "image/webp"],
  },
  organizerBanner: {
    maxSizeMb: 5,
    allowedMimeTypes: ["image/png", "image/jpeg", "image/webp"],
  },
};
