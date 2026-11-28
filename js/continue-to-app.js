const target = new URL(document.querySelector('a').href);
target.search = window.location.search;
target.hash = window.location.hash;
const next = target.searchParams.get('next');
try {
  if (next && new URL(next, target).origin !== target.origin) target.searchParams.delete('next');
} catch {
  target.searchParams.delete('next');
}
window.location.replace(target);
