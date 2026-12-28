import { renderToStaticMarkup } from 'react-dom/server';
import { expect, it } from 'vitest';
import Icon from './Icon';

it('renderiza los iconos usados en la navegación del DM sin depender de texto de Material Symbols', () => {
  const names = [
    'edit_note', 'present_to_all', 'bookmark', 'campaign', 'chevron_right',
    'landscape', 'notifications_active', 'progress_activity', 'refresh', 'savings',
    'graphic_eq', 'emoji_events', 'camping', 'share', 'content_copy',
  ];
  const html = renderToStaticMarkup(<>{names.map(name => <Icon key={name} name={name} />)}</>);

  expect(html.match(/<svg/g)).toHaveLength(names.length);
  for (const name of names) expect(html).not.toContain(`>${name}</span>`);
});
