export { notificationRoutes } from './notification.routes.js'
export {
  dispatch,
  dispatchToMany,
  sendPushToUser,
  sendPushToUsers,
  getUserPreferences,
  updateUserPreferences,
  markAsRead,
  markAllAsRead,
  getUnreadCount,
  listNotifications,
} from './notification.service.js'
export { registerDeviceToken, deactivateDeviceToken } from './deviceTokens.js'
export type {
  CreateNotificationPayload,
  NotificationType,
  NotificationCategory,
  NotificationRole,
  NotificationChannel,
  NotificationPreferences,
  NotificationMetadata,
} from './notification.types.js'
