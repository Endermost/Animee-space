// Polite crawlers only. WAF is the enforcement layer; robots.txt is advisory.
const allowed = ['Googlebot', 'Google-Extended', 'bingbot', 'GPTBot', 'OAI-SearchBot', 'ChatGPT-User', 'ClaudeBot', 'Claude-SearchBot', 'Claude-User', 'Claude-Web', 'anthropic-ai'];
export function approvedRobots(original) {
  const lines = original.split(/\r?\n/);
  const sitemaps = lines.filter(line => /^sitemap:/i.test(line));
  const directives = lines.filter(line => /^(allow|disallow):/i.test(line));
  return [...allowed.map(bot => `User-agent: ${bot}`), ...directives, '', 'User-agent: *', 'Disallow: /', '', ...sitemaps, ''].join('\n');
}
