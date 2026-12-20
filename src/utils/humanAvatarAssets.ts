import { HumanAvatarId } from '../types/game';
import arjunPng from '../assets/avatars/human/arjun.png';
import anayaPng from '../assets/avatars/human/anaya.png';
import kabirPng from '../assets/avatars/human/kabir.png';
import zaraPng from '../assets/avatars/human/zara.png';
import rohanPng from '../assets/avatars/human/rohan.png';
import meeraPng from '../assets/avatars/human/meera.png';
import devPng from '../assets/avatars/human/dev.png';
import ishaPng from '../assets/avatars/human/isha.png';
import vikramPng from '../assets/avatars/human/vikram.png';
import sanaPng from '../assets/avatars/human/sana.png';
import imaniPng from '../assets/avatars/human/imani.png';
import leoPng from '../assets/avatars/human/leo.png';

export const HUMAN_AVATAR_ASSETS: Record<HumanAvatarId, string> = {
  arjun: arjunPng,
  anaya: anayaPng,
  kabir: kabirPng,
  zara: zaraPng,
  rohan: rohanPng,
  meera: meeraPng,
  dev: devPng,
  isha: ishaPng,
  vikram: vikramPng,
  sana: sanaPng,
  imani: imaniPng,
  leo: leoPng,
};

export function getHumanAvatarAssetUrl(id: HumanAvatarId): string | null {
  return Object.prototype.hasOwnProperty.call(HUMAN_AVATAR_ASSETS, id)
    ? HUMAN_AVATAR_ASSETS[id]
    : null;
}
