import { createElement } from 'react';
import { GiCrossedSwords } from 'react-icons/gi';
import {
  MdSettings, MdSearch, MdPerson, MdOutlineImage, MdReplay, MdOutlineStarBorder, MdStar,
  MdOutlineDescription, MdArrowBack, MdVolumeUp, MdVolumeOff, MdPlayArrow, MdDownload, MdUpload,
  MdGroupAdd, MdAutorenew, MdRestartAlt, MdDarkMode, MdHistoryEdu, MdVisibilityOff, MdAdd, MdDeleteForever, MdMenuBook,
  MdNotificationsNone, MdAutoStories, MdBackpack, MdBolt, MdCheck, MdCurrencyExchange, MdDirectionsRun,
  MdExpandMore, MdExplore, MdHandshake, MdLightbulb, MdMoreHoriz, MdMusicNote,
  MdQuestionMark, MdSchool, MdShield, MdOutlineShield, MdCasino, MdPsychology,
  MdWarning, MdAutoAwesome, MdFavorite, MdHourglassBottom, MdBedtime, MdInventory2,
  MdTrendingUp, MdVolunteerActivism, MdClose, MdPersonOutline, MdDevices,
  MdOutlineHome, MdOutlineBadge, MdOutlineMap, MdOutlineAdminPanelSettings, MdMenu, MdArrowForward, MdOutlinePersonAdd,
  MdTheaterComedy, MdVisibility, MdPlayCircle, MdLock, MdGroups, MdHistory, MdAltRoute, MdRecordVoiceOver,
  MdBookmark, MdCampaign, MdChevronRight, MdEditNote, MdLandscape, MdNotificationsActive,
  MdPresentToAll, MdRefresh, MdSavings, MdGraphicEq, MdEmojiEvents, MdShare, MdContentCopy,
  MdCloudDone, MdCloudOff, MdSyncProblem, MdSync, MdLogin, MdLogout, MdOutlineLockPerson, MdLockReset, MdMail, MdSave,
} from 'react-icons/md';

// Las acciones, los selectores y la ayuda siguen siendo legibles sin la fuente remota.
const symbols = new Map(Object.entries({
  settings:MdSettings, search:MdSearch, person:MdPerson, image:MdOutlineImage, replay:MdReplay,
  star_border:MdOutlineStarBorder, star:MdStar, description:MdOutlineDescription, arrow_back:MdArrowBack,
  volume_up:MdVolumeUp, volume_off:MdVolumeOff, play_arrow:MdPlayArrow, download:MdDownload, upload:MdUpload,
  group_add:MdGroupAdd, autorenew:MdAutorenew, restart_alt:MdRestartAlt, dark_mode:MdDarkMode,
  history_edu:MdHistoryEdu, visibility_off:MdVisibilityOff, add:MdAdd, delete_forever:MdDeleteForever, menu_book:MdMenuBook,
  person_outline:MdPersonOutline, devices:MdDevices, login:MdLogin, logout:MdLogout, shield_lock:MdOutlineLockPerson,
  lock_reset:MdLockReset, mail:MdMail, save:MdSave,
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
  bookmark:MdBookmark, campaign:MdCampaign, chevron_right:MdChevronRight, edit_note:MdEditNote,
  landscape:MdLandscape, notifications_active:MdNotificationsActive, present_to_all:MdPresentToAll,
  progress_activity:MdAutorenew, refresh:MdRefresh, savings:MdSavings,
  graphic_eq:MdGraphicEq, emoji_events:MdEmojiEvents, camping:MdBedtime,
  share:MdShare, content_copy:MdContentCopy,
  cloud_done:MdCloudDone, cloud_off:MdCloudOff, sync_problem:MdSyncProblem, sync:MdSync,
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
