import { writeFile } from "node:fs/promises";
import { join } from "node:path";

type Repository = { owner: string; repo: string };
type CompareParams = Repository & { basehead: string; per_page: number };
type Commit = { sha: string; commit: { message: string } };
type Comparison = { status: string; merge_base_commit?: { sha: string }; commits: Commit[] };
type Response<T> = { data: T };

export type ReleaseContext = { repo: Repository; sha: string; serverUrl: string };
export type ReleaseClient = {
  paginate: {
    (route: string, params: CompareParams, select: (response: Response<Comparison>) => Commit[]): Promise<Commit[]>;
    iterator(route: string, params: Repository): AsyncIterable<Response<{ draft: boolean; tag_name: string }[]>>;
  };
  request(route: string, params: CompareParams): Promise<Response<Comparison>>;
  rest: { git: { createRef(params: Repository & { ref: string; sha: string }): Promise<unknown> } };
};

async function releaseNotes(github: ReleaseClient, context: ReleaseContext) {
  const compare = "GET /repos/{owner}/{repo}/compare/{basehead}";
  const { repo, sha, serverUrl } = context;
  let previous;
  for await (const { data } of github.paginate.iterator("GET /repos/{owner}/{repo}/releases", repo)) {
    const published = data.find((release) => !release.draft);
    if (published) {
      previous = published.tag_name;
      break;
    }
  }
  if (!previous) {
    return `Initial release at ${sha}.\n`;
  }

  const { data } = await github.request(compare, { ...repo, basehead: `${previous}...${sha}`, per_page: 1 });
  let base = previous;
  let heading = `Changes since ${previous}`;
  if (data.status === "diverged") {
    const ancestor = data.merge_base_commit?.sha;
    if (typeof ancestor !== "string" || !/^[0-9a-f]{40}$/.test(ancestor)) {
      throw new Error(`No valid common ancestor for ${previous} and ${sha}`);
    }
    base = ancestor;
    heading = `Changes since the common ancestor with ${previous}`;
  } else if (data.status !== "ahead") {
    throw new Error(`Release commit ${sha} is ${data.status} relative to ${previous}`);
  }

  const basehead = `${base}...${sha}`;
  const commits = await github.paginate(compare, { ...repo, basehead, per_page: 100 }, ({ data }) => data.commits);
  const changes = commits.map(({ sha, commit }) => `- ${sha.slice(0, 12)} ${commit.message.split("\n", 1)[0]}`);
  const changelog = `${serverUrl}/${repo.owner}/${repo.repo}/compare/${basehead}`;
  return `## ${heading}\n\n${changes.join("\n")}\n\n**Full changelog**: ${changelog}\n`;
}

export async function prepareRelease({ github, context, runnerTemp }: {
  github: ReleaseClient;
  context: ReleaseContext;
  runnerTemp: string;
}) {
  const notes = await releaseNotes(github, context);
  await writeFile(join(runnerTemp, "release-notes.md"), notes);
  await github.rest.git.createRef({ ...context.repo, ref: `refs/tags/release-${context.sha}`, sha: context.sha });
}
