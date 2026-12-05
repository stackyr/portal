import { Task } from '../models/Task.js';
import { Workspace } from '../models/Workspace.js';

export async function recalcWorkspaceProgress(workspaceId) {
  if (!workspaceId) return 0;
  const tasks = await Task.find({ workspaceId }).select('status').lean();
  const progressPercent = tasks.length
    ? Math.round((tasks.filter((t) => t.status === 'DONE').length / tasks.length) * 100)
    : 0;

  await Workspace.findByIdAndUpdate(workspaceId, { progressPercent });
  return progressPercent;
}
