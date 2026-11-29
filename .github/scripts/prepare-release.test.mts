import assert from "node:assert/strict";
import { mkdir, mkdtemp, readFile, rm } from "node:fs/promises";
import { join } from "node:path";
import test from "node:test";
import { prepareRelease, type ReleaseClient } from "./prepare-release.mts";

const context = { repo: { owner: "joshuarli", repo: "swift-bylaws" }, sha: "a".repeat(40), serverUrl: "https://github.com" };
const previous = `release-${"b".repeat(40)}`;
const mergeBase = "c".repeat(40);

function client(status: string, createRef: ReleaseClient["rest"]["git"]["createRef"]): ReleaseClient {
  const paginate = async (...[_route, params, select]: Parameters<ReleaseClient["paginate"]>) => {
    assert.equal(params.basehead, `${mergeBase}...${context.sha}`);
    return select({ data: { status, commits: [{ sha: context.sha, commit: { message: "Fix releases\n\nBody" } }] } });
  };
  async function* releasePages() {
    yield { data: [{ draft: true, tag_name: "pending" }, { draft: false, tag_name: previous }] };
  }
  return {
    paginate: Object.assign(paginate, { iterator: releasePages }),
    request: async (_route, params) => {
      assert.equal(params.basehead, `${previous}...${context.sha}`);
      return { data: { status, merge_base_commit: { sha: mergeBase }, commits: [] } };
    },
    rest: { git: { createRef } },
  };
}

test("writes a divergent changelog before creating the tag", async (t) => {
  await mkdir(".work/tmp", { recursive: true });
  const temp = await mkdtemp(".work/tmp/release-notes-");
  t.after(() => rm(temp, { recursive: true }));
  let tagged = false;
  const github = client("diverged", async (ref) => {
    const notes = await readFile(join(temp, "release-notes.md"), "utf8");
    assert.match(notes, /Changes since the common ancestor/);
    assert.match(notes, /- aaaaaaaaaaaa Fix releases/);
    assert.ok(notes.includes(`${mergeBase}...${context.sha}`));
    assert.deepEqual(ref, { ...context.repo, ref: `refs/tags/release-${context.sha}`, sha: context.sha });
    tagged = true;
  });
  await prepareRelease({ github, context, runnerTemp: temp });
  assert.equal(tagged, true);
});

test("rejects a release behind the last published commit before writing the tag", async () => {
  const github = client("behind", async () => {
    assert.fail("tag was created for a stale release");
  });
  await assert.rejects(prepareRelease({ github, context, runnerTemp: ".work/tmp" }), /is behind relative to/);
});
