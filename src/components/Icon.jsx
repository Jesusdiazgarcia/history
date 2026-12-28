import { createElement } from 'react';
import { GiCrossedSwords } from 'react-icons/gi';
import {
  MdNotificationsNone, MdAutoStories, MdBackpack, MdBolt, MdCheck, MdCurrencyExchange, MdDirectionsRun,
  MdExpandMore, MdExplore, MdHandshake, MdLightbulb, MdMoreHoriz, MdMusicNote,
  MdQuestionMark, MdSchool, MdShield, MdOutlineShield, MdCasino, MdPsychology,
  MdWarning, MdAutoAwesome, MdFavorite, MdHourglassBottom, MdBedtime, MdInventory2,
  MdTrendingUp, MdVolunteerActivism, MdClose, MdPersonOutline, MdDevices,
  MdOutlineHome, MdOutlineBadge, MdOutlineMap, MdOutlineAdminPanelSettings, MdMenu, MdArrowForward, MdOutlinePersonAdd,
  MdTheaterComedy, MdVisibility, MdPlayCircle, MdLock, MdGroups, MdHistory, MdAltRoute, MdRecordVoiceOver,
} from 'react-icons/md';

// Las acciones, los selectores y la ayuda siguen siendo legibles sin la fuente remota.
const symbols = new Map(Object.entries({
  person_outline:MdPersonOutline, devices:MdDevices,
  home:MdOutlineHome, badge:MdOutlineBadge, map:MdOutlineMap, shield_person:MdOutlineAdminPanelSettings,
  menu:MdMenu, arrow_forward:MdArrowForward, person_add:MdOutlinePersonAdd,
  notifications:MdNotificationsNone, swords:GiCrossedSwords, auto_stories:MdAutoStories, backpack:MdBackpack, bolt:MdBolt,
  check:MdCheck, currency_exchange:MdCurrencyExchange, directions_run:MdDirectionsRun,
  expand_more:MdExpandMore, explore:MdExplore, handshake:MdHandshake, lightbulb:MdLightbulb,
  more_horiz:MdMoreHoriz, music_note:MdMusicNote, question_mark:MdQuestionMark,
  school:MdSchool, shield:MdOutlineShield, shield_filled:MdShield, casino:MdCasino, psychology:MdPsychology,
  warning:MdWarning, auto_awesome:MdAutoAwesome, favorite:MdFavorite,
  hourglass_bottom:MdHourglassBottom, bedtime:MdBedtime, inventory_2:MdInventory2,
  trending_up:MdTrendingUp, volunteer_activism:MdVolunteerActivism, close:MdClose,
  theater_comedy:MdTheaterComedy, visibility:MdVisibility, play_circle:MdPlayCircle, lock:MdLock,
  groups:MdGroups, history:MdHistory, alt_route:MdAltRoute, record_voice_over:MdRecordVoiceOver,
}).map(([key, glyph]) => [key, createElement(glyph, { size:'1em', style:{ display:'block' } })]));

export default function Icon({ name, size = 18, className = '', fill = false }) {
  if (name === 'd20') return (
    <svg aria-hidden="true" className={className} width={size} height={size} viewBox="0 0 24 24"
      fill="none" stroke="currentColor" strokeWidth="1.3" strokeLinejoin="round">
      <path d="M12 1 22 6.7v10.7L12 23 2 17.4V6.7ZM12 1 6 15h12ZM2 6.7l10 2 10-2M6 15l-4 2.4M18 15l4 2.4M6 15l6 8 6-8" />
    </svg>
  );
  return (
    <span
      className={`material-symbols-outlined ${className}`}
      style={{
        fontSize: `${size}px`,
        fontVariationSettings: `'FILL' ${fill ? 1 : 0}, 'wght' 400, 'GRAD' 0, 'opsz' 24`,
      }}
      aria-hidden="true"
    >
      {symbols.get(name === 'shield' && fill ? 'shield_filled' : name) || name}
    </span>
  );
}
