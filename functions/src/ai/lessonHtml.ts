// Provider output must only use basic formatting, without attributes.
export function isLessonHtml(html: unknown): html is string {
  return typeof html === 'string' && !!html.trim()
    && !html.replace(/<\/?(?:h2|h3|p|ul|ol|li|strong|em|br)\s*\/?>/gi, '').includes('<')
}
