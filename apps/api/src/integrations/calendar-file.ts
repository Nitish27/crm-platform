import type { CalendarMeeting } from '../generated/prisma/client.js';

const calendarDate = (date: Date) =>
  date
    .toISOString()
    .replace(/[-:]/g, '')
    .replace(/\.\d+Z$/, 'Z');
const calendarText = (text: string) =>
  text
    .replaceAll('\\', '\\\\')
    .replace(/\r\n|\r|\n/g, '\\n')
    .replace(/[,;]/g, (character) => '\\' + character);

function fold(line: string) {
  let bytes = 0;
  let output = '';
  for (const character of line) {
    const size = Buffer.byteLength(character);
    if (bytes + size > 75) {
      output += '\r\n ';
      bytes = 1;
    }
    output += character;
    bytes += size;
  }
  return output;
}

export function calendarFile(meeting: CalendarMeeting) {
  return (
    [
      'BEGIN:VCALENDAR',
      'VERSION:2.0',
      'PRODID:-//CRM Platform//Meeting//EN',
      'BEGIN:VEVENT',
      'UID:' + meeting.id + '@crm-platform',
      'DTSTAMP:' + calendarDate(meeting.updatedAt),
      'DTSTART:' + calendarDate(meeting.startsAt),
      'DTEND:' + calendarDate(meeting.endsAt),
      'SUMMARY:' + calendarText(meeting.title),
      'DESCRIPTION:' + calendarText(meeting.description),
      'SEQUENCE:' + meeting.revision,
      'STATUS:' + (meeting.cancelledAt ? 'CANCELLED' : 'CONFIRMED'),
      'END:VEVENT',
      'END:VCALENDAR',
    ]
      .map(fold)
      .join('\r\n') + '\r\n'
  );
}
