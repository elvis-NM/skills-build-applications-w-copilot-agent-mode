import mongoose from 'mongoose';
import { Activity, Team, User, Workout } from '../models/index.js';

function httpError(message: string, status: number) {
  return Object.assign(new Error(message), { status });
}

function asRecord(value: unknown): Record<string, unknown> | undefined {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
    ? value as Record<string, unknown>
    : undefined;
}

function validObjectId(value: unknown): value is string {
  return typeof value === 'string' && mongoose.isObjectIdOrHexString(value);
}

function activityFocus(type: string | undefined) {
  if (!type) return undefined;
  const normalized = type.trim().toLowerCase();
  if (['run', 'cycle', 'walk', 'cardio'].includes(normalized)) return 'endurance';
  if (['strength', 'weights', 'lift'].includes(normalized)) return 'strength';
  if (['yoga', 'mobility', 'stretch'].includes(normalized)) return 'mobility';
  return normalized;
}

export async function listActivities() {
  return Activity.find().lean();
}

export async function createActivity(input: unknown) {
  const record = asRecord(input);
  if (!record) throw httpError('Activity input must be an object', 400);
  const { userId, teamId, type, minutes } = record;
  if (!validObjectId(userId) || !validObjectId(teamId)) {
    throw httpError('userId and teamId must be well-formed ObjectIds', 400);
  }
  if (typeof type !== 'string' || type.trim().length === 0) {
    throw httpError('type is required', 400);
  }
  if (typeof minutes !== 'number' || !Number.isFinite(minutes) || minutes <= 0) {
    throw httpError('minutes must be a positive number', 400);
  }
  const [user, team] = await Promise.all([User.exists({ _id: userId }), Team.exists({ _id: teamId })]);
  if (!user || !team) throw httpError('userId or teamId does not reference an existing record', 404);
  return Activity.create({
    user: userId,
    team: teamId,
    type: type.trim(),
    minutes,
    points: minutes,
    occurredAt: new Date(),
  });
}

export async function listTeams() {
  return Team.find().lean();
}

export async function createTeam(input: unknown) {
  const record = asRecord(input);
  if (!record) throw httpError('Team input must be an object', 400);
  const { name, mascot, members } = record;
  if (typeof name !== 'string' || name.trim().length === 0) {
    throw httpError('name is required', 400);
  }
  if (typeof mascot !== 'string' || mascot.trim().length === 0) {
    throw httpError('mascot is required', 400);
  }
  const memberIds = members === undefined ? [] : members;
  if (!Array.isArray(memberIds) || memberIds.some((member) => !validObjectId(member))) {
    throw httpError('members must be an array of well-formed ObjectIds', 400);
  }
  const uniqueIds = [...new Set(memberIds)];
  if (uniqueIds.length > 0) {
    const existing = await User.find({ _id: { $in: uniqueIds } }).select('_id').lean();
    if (existing.length !== uniqueIds.length) {
      throw httpError('members must reference existing users', 404);
    }
  }
  return Team.create({ name: name.trim(), mascot: mascot.trim(), members: uniqueIds });
}

export async function getLeaderboard() {
  const entries = await Activity.aggregate<{ teamName: string; totalPoints: number }>([
    { $group: { _id: '$team', totalPoints: { $sum: '$points' } } },
    { $sort: { totalPoints: -1 } },
    { $lookup: { from: 'teams', localField: '_id', foreignField: '_id', as: 'team' } },
    { $unwind: '$team' },
    { $project: { _id: 0, teamName: '$team.name', totalPoints: 1 } },
  ]);
  return entries.map((entry, index) => ({ ...entry, rank: index + 1 }));
}

export async function suggestWorkouts(userEmail: string) {
  const user = await User.findOne({ email: userEmail }).lean();
  if (!user) throw httpError('User not found', 404);
  const recent = await Activity.findOne({ user: user._id }).sort({ occurredAt: -1 }).lean();
  const recentFocus = activityFocus(recent?.type);
  const goal = typeof user.fitnessGoal === 'string' ? user.fitnessGoal.trim().toLowerCase() : '';
  const focus = recentFocus ?? goal;
  if (!focus) return [];
  const workout = await Workout.findOne({ focus }).lean();
  if (!workout) return [];
  const reason = recent && recentFocus
    ? `Recent ${recent.type} activity suggests ${focus} training.`
    : goal
      ? `Your ${goal} fitness goal suggests ${focus} training.`
      : `This workout matches your recent activity pattern.`;
  return [{ ...workout, reason }];
}

export { User };
