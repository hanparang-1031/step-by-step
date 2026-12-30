// GitHub 비공개 저장소와 주고받는 일만 한다. 여러 파일을 한 번에 올리고, 그 사이 다른 기기가 올렸으면 거절당한다(덮어쓰지 않는다).
export const REPO = 'step-by-step-data';
const API = 'https://api.github.com';
export class GitError extends Error { constructor(kind, message) { super(message); this.kind = kind; } }
const TEXT = { key: '접속 열쇠가 맞지 않거나 기간이 끝났습니다. 새 열쇠를 만들어 넣어 주세요.', repo: `GitHub에서 ${REPO} 저장소를 찾지 못했습니다. 저장소를 만들었는지, 열쇠를 만들 때 이 저장소를 골랐는지 확인해 주세요.`, write: '이 열쇠로는 기록을 올릴 수 없습니다. 열쇠의 Contents 권한을 Read and write로 바꿔 주세요.', open: `${REPO} 저장소가 공개되어 있어 기록을 올리지 않았습니다. GitHub에서 비공개로 바꿔 주세요.`, busy: 'GitHub이 잠시 쉬어 달라고 합니다. 조금 뒤에 다시 맞춥니다.', net: '인터넷에 연결되지 않았습니다. 연결되면 저절로 맞춥니다.' };
const fail = kind => { throw new GitError(kind, TEXT[kind]); };
const bytes = b64 => Uint8Array.from(atob(b64.replace(/\s/g, '')), c => c.charCodeAt(0));
export async function blobSha(body) {
  const data = new TextEncoder().encode(body), head = new TextEncoder().encode(`blob ${data.length}\0`), all = new Uint8Array(head.length + data.length); all.set(head); all.set(data, head.length);
  return [...new Uint8Array(await crypto.subtle.digest('SHA-1', all))].map(x => x.toString(16).padStart(2, '0')).join('');
}
export function github(key, get = (...a) => fetch(...a)) {
  let root = '', branch = 'main', tag = '', last = null;
  async function ask(path, { method = 'GET', body, headers, pass = [] } = {}) {
    let r;
    try { r = await get(API + path, { method, cache: 'no-store', headers: { Accept: 'application/vnd.github+json', Authorization: `Bearer ${key}`, ...(body && { 'Content-Type': 'application/json' }), ...headers }, body: body && JSON.stringify(body) }); } catch { fail('net'); }
    if (r.ok || pass.includes(r.status)) return r;
    if (r.status === 401) fail('key');
    if (r.status === 429 || (r.status === 403 && (r.headers.get('x-ratelimit-remaining') === '0' || r.headers.get('retry-after')))) fail('busy');
    if (r.status === 403) fail('write');
    if (r.status === 404) fail(method === 'GET' ? 'repo' : 'write');
    if (r.status >= 500) fail('busy');
    throw new GitError('other', `GitHub이 요청을 받지 않았습니다(${r.status}).`);
  }
  const json = async (...a) => (await ask(...a)).json();
  return {
    async open() {
      if (root) return;
      const me = await json('/user'), path = `/repos/${me.login}/${REPO}`, repo = await json(path);
      if (!repo.private) fail('open');
      branch = repo.default_branch || 'main';
      const r = await ask(`${path}/git/ref/heads/${branch}`, { pass: [404, 409] });
      // 빈 저장소에는 첫 파일을 하나 올려야 그다음 일을 할 수 있다.
      if (!r.ok) await ask(`${path}/contents/README.md`, { method: 'PUT', body: { message: 'Step By Step 기록 저장소 시작', content: btoa(unescape(encodeURIComponent('# Step By Step 기록\n\nStep By Step이 목표와 기록을 두는 곳입니다. records 폴더는 앱이 고치므로 직접 바꾸지 마세요.\n'))) } });
      root = path;
    },
    async head() {
      const r = await ask(`${root}/git/ref/heads/${branch}`, { headers: tag ? { 'If-None-Match': tag } : {}, pass: [304] });
      if (r.status !== 304) { tag = r.headers.get('etag') || ''; last = (await r.json()).object.sha; }
      return last;
    },
    async files(head) { const t = await json(`${root}/git/trees/${head}?recursive=1`); return Object.fromEntries(t.tree.filter(x => x.type === 'blob' && /^records\/[\w-]+\.json$/.test(x.path)).map(x => [x.path, x.sha])); },
    async read(sha) { return new TextDecoder().decode(bytes((await json(`${root}/git/blobs/${sha}`)).content)); },
    // 올렸으면 새 위치를, 그 사이 다른 기기가 먼저 올렸으면 null을 준다.
    async write(head, files, message) {
      const tree = await json(`${root}/git/trees`, { method: 'POST', body: { base_tree: head, tree: Object.entries(files).map(([path, content]) => ({ path, mode: '100644', type: 'blob', content })) } });
      const commit = await json(`${root}/git/commits`, { method: 'POST', body: { message, tree: tree.sha, parents: [head] } });
      const r = await ask(`${root}/git/refs/heads/${branch}`, { method: 'PATCH', body: { sha: commit.sha, force: false }, pass: [409, 422] });
      if (!r.ok) return null;
      last = commit.sha; tag = ''; return last;
    },
  };
}
