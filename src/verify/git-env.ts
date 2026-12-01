const REPOSITORY_VARIABLES = ['GIT_DIR', 'GIT_WORK_TREE', 'GIT_INDEX_FILE'];

export function gitEnv(): NodeJS.ProcessEnv {
  const env = { ...process.env };
  for (const key of REPOSITORY_VARIABLES) delete env[key];
  return env;
}
