import { Notification } from '../models/Notification.js';
import { uid } from '../utils/uid.js';

export async function pushNotification({
  recipientRoles = ['FOUNDER'],
  recipientUserIds = [],
  division = 'ALL',
  category = 'STATUS',
  type,
  title,
  message,
  link = '',
}) {
  const cleanUsers = Array.from(new Set((recipientUserIds || []).filter(Boolean)));

  const doc = await Notification.create({
    _id: uid('ntf'),
    recipientRoles,
    recipientUserIds: cleanUsers,
    division,
    category,
    type,
    title,
    message,
    link,
    isRead: false,
    readByUserIds: [],
    createdAt: new Date().toISOString(),
  });

  return doc.toJSON();
}
