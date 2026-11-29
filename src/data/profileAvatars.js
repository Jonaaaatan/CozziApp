export const PROFILE_AVATARS = [
  { id: 'chef', label: 'Cozzi', source: require('../../assets/cozziIcon.jpg') },
  { id: 'pan', label: 'Chef con sartén', source: require('../../assets/profilepic1.png') },
  { id: 'cupcake', label: 'Chef cocinando', source: require('../../assets/profilepic2.png') },
  { id: 'salad', label: 'Chef creativo', source: require('../../assets/profilepic3.png') },
  { id: 'pizza', label: 'Chef con pizza', source: require('../../assets/profilepic4.png') },
];

export const DEFAULT_PROFILE_AVATAR_ID = 'chef';

export function getProfileAvatar(avatarId) {
  return PROFILE_AVATARS.find((avatar) => avatar.id === avatarId) || PROFILE_AVATARS[0];
}
