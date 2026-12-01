const REPOSITORY_VARIABLES = ['GIT_DIR', 'GIT_WORK_TREE', 'GIT_INDEX_FILE'];

/** The environment without the variables a git hook sets, so a git call acts on the folder it runs in. */
export function gitEnv(): NodeJS.ProcessEnv {
  const env = { ...process.env };
  for (const key of REPOSITORY_VARIABLES) delete env[key];
  return env;
}
