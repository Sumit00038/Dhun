/**
 * Shared TypeScript-style JSDoc types for Dhun
 * These will be expanded and can later be converted to real .ts files.
 */

/**
 * @typedef {'user' | 'artist' | 'admin'} UserRole
 */

/**
 * @typedef {Object} User
 * @property {string} id
 * @property {string} email
 * @property {string} displayName
 * @property {UserRole} role
 * @property {string} [avatarUrl]
 * @property {Date} createdAt
 */

/**
 * @typedef {Object} Track
 * @property {string} id
 * @property {string} title
 * @property {string} artistId
 * @property {string} [albumId]
 * @property {string} [genreId]
 * @property {string} artworkUrl
 * @property {'licensed_upload' | 'provider'} audioSource
 * @property {string} audioStorageKey
 * @property {number} duration
 * @property {string} licenseId
 * @property {'pending' | 'approved' | 'rejected'} status
 * @property {boolean} isPublished
 */

/**
 * @typedef {Object} Playlist
 * @property {string} id
 * @property {string} name
 * @property {string} userId
 * @property {boolean} isPublic
 * @property {string[]} trackIds
 */

export {};
