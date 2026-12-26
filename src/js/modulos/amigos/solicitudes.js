// Enviar, cancelar y aceptar solicitudes, y eliminar amistades.
import { appState, getCurrentUser } from "../../nucleo/estado.js";
import { db, doc, getDoc, updateDoc } from "../../nucleo/supabase/index.js";
import { saveNotificationsToStorage, saveRemoteNotificationReadState } from "../notificaciones/almacen.js";
import { notificationsCache, renderNotifications } from "../notificaciones/notificaciones.js";

export async function sendFriendRequest(toUserId) {
  const sessionUser = getCurrentUser();
  if (!sessionUser) throw new Error("No autenticado");
  const fromUserRef = doc(db, "users", sessionUser.uid);
  const toUserRef = doc(db, "users", toUserId);
  const [fromUserDoc, toUserDoc] = await Promise.all([getDoc(fromUserRef), getDoc(toUserRef)]);
  if (!fromUserDoc.exists() || !toUserDoc.exists()) throw new Error("Usuario no encontrado");

  const fromData = fromUserDoc.data();
  const toData = toUserDoc.data();
  if ((fromData.friends || []).includes(toUserId)) return;
  await updateDoc(fromUserRef, {
    friendRequestsSent: [...new Set([...(fromData.friendRequestsSent || []), toUserId])],
    sentFriendRequests: [...new Set([...(fromData.sentFriendRequests || []), toUserId])],
  });
  await updateDoc(toUserRef, {
    friendRequests: [...new Set([...(toData.friendRequests || []), sessionUser.uid])],
  });
}

export async function cancelFriendRequest(toUserId) {
  const sessionUser = getCurrentUser();
  if (!sessionUser) throw new Error("No autenticado");
  const fromUserRef = doc(db, "users", sessionUser.uid);
  const toUserRef = doc(db, "users", toUserId);
  const [fromUserDoc, toUserDoc] = await Promise.all([getDoc(fromUserRef), getDoc(toUserRef)]);
  if (!fromUserDoc.exists() || !toUserDoc.exists()) throw new Error("Usuario no encontrado");

  const fromData = fromUserDoc.data();
  const toData = toUserDoc.data();
  await updateDoc(fromUserRef, {
    friendRequestsSent: [
      ...new Set([...(fromData.friendRequestsSent || []), ...(fromData.sentFriendRequests || [])]),
    ].filter((id) => id !== toUserId),
    sentFriendRequests: [
      ...new Set([...(fromData.friendRequestsSent || []), ...(fromData.sentFriendRequests || [])]),
    ].filter((id) => id !== toUserId),
  });
  await updateDoc(toUserRef, {
    friendRequests: (toData.friendRequests || []).filter((id) => id !== sessionUser.uid),
  });
}

export async function removeFriend(friendId) {
  const sessionUser = getCurrentUser();
  if (!sessionUser) throw new Error("No autenticado");
  const currentRef = doc(db, "users", sessionUser.uid);
  const friendRef = doc(db, "users", friendId);
  const [currentSnap, friendSnap] = await Promise.all([getDoc(currentRef), getDoc(friendRef)]);
  if (!currentSnap.exists() || !friendSnap.exists()) throw new Error("Usuario no encontrado");
  await updateDoc(currentRef, {
    friends: (currentSnap.data().friends || []).filter((id) => id !== friendId),
  });
  await updateDoc(friendRef, {
    friends: (friendSnap.data().friends || []).filter((id) => id !== sessionUser.uid),
  });
  if (appState.profile) {
    appState.profile.friends = (appState.profile.friends || []).filter((id) => id !== friendId);
  }
}

export async function acceptFriendRequestFromNotif(fromUserId) {
  await acceptFriendRequest(fromUserId);
  const notification = notificationsCache.find((item) => item.id === `friendreq_${fromUserId}`);
  if (notification) notification.viewed = true;
  saveNotificationsToStorage(notificationsCache);
  saveRemoteNotificationReadState(getCurrentUser()?.uid, [`friendreq_${fromUserId}`]);
  renderNotifications();
}

export async function acceptFriendRequest(fromUserId) {
  const sessionUser = getCurrentUser();
  if (!sessionUser) throw new Error("No autenticado");
  const currentUserRef = doc(db, "users", sessionUser.uid);
  const fromUserRef = doc(db, "users", fromUserId);

  const currentUserDoc = await getDoc(currentUserRef);
  const fromUserDoc = await getDoc(fromUserRef);
  if (!currentUserDoc.exists() || !fromUserDoc.exists()) throw new Error("Usuario no encontrado");

  const currentUserData = currentUserDoc.data();
  const fromUserData = fromUserDoc.data();

  const newCurrentUserFriends = [...new Set([...(currentUserData.friends || []), fromUserId])];
  const newFromUserFriends = [...new Set([...(fromUserData.friends || []), sessionUser.uid])];
  const newCurrentUserFriendRequests = (currentUserData.friendRequests || []).filter(
    (id) => id !== fromUserId,
  );
  const newFromUserSentRequests = [
    ...new Set([...(fromUserData.friendRequestsSent || []), ...(fromUserData.sentFriendRequests || [])]),
  ].filter((id) => id !== sessionUser.uid);

  await updateDoc(currentUserRef, {
    friends: newCurrentUserFriends,
    friendRequests: newCurrentUserFriendRequests,
  });

  await updateDoc(fromUserRef, {
    friends: newFromUserFriends,
    friendRequestsSent: newFromUserSentRequests,
    sentFriendRequests: newFromUserSentRequests,
  });
}
