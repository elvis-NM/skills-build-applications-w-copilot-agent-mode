import { describe, expect, it } from 'vitest';
import { MongoMemoryServer } from 'mongodb-memory-server';
import mongoose from 'mongoose';
import { seed } from '../src/scripts/seed.js';
import { Activity, Team, User, Workout } from '../src/models/index.js';

describe('OctoFit data contract', () => {
  it('requires meaningful user identity and goals', async () => {
    const user = new User({});
    const error = user.validateSync();
    expect(error?.errors.name).toBeDefined();
    expect(error?.errors.email).toBeDefined();
    expect(error?.errors.fitnessGoal).toBeDefined();
    const blank = new User({ name: ' ', email: ' ', fitnessGoal: ' ' });
    expect(blank.validateSync()?.errors.name).toBeDefined();
    expect(blank.validateSync()?.errors.email).toBeDefined();
    expect(blank.validateSync()?.errors.fitnessGoal).toBeDefined();
    const trimmed = new User({ name: ' Mona ', email: ' mona@example.com ', fitnessGoal: ' endurance ' });
    expect(trimmed.validateSync()).toBeUndefined();
    expect(trimmed.name).toBe('Mona');
    expect(trimmed.email).toBe('mona@example.com');
    expect(trimmed.fitnessGoal).toBe('endurance');
  });
  it('requires teams to have a name, mascot, and members array', () => {
    const team = new Team({ name: 'Octocats', mascot: 'Mona', members: [] });
    expect(team.validateSync()).toBeUndefined();
    const defaulted = new Team({ name: 'Robocats', mascot: 'Hubot' });
    expect(Array.isArray(defaulted.members)).toBe(true);
    expect(defaulted.members).toHaveLength(0);
    const memberId = new mongoose.Types.ObjectId();
    const withMember = new Team({ name: 'Codecats', mascot: 'Copilot', members: [memberId.toString()] });
    expect(withMember.members.map((member) => member.toString())).toEqual([memberId.toString()]);
    const missing = new Team({}).validateSync();
    expect(missing?.errors.name).toBeDefined();
    expect(missing?.errors.mascot).toBeDefined();
    const blank = new Team({ name: ' ', mascot: ' ' }).validateSync();
    expect(blank?.errors.name).toBeDefined();
    expect(blank?.errors.mascot).toBeDefined();
    const trimmed = new Team({ name: ' Octocats ', mascot: ' Mona ' });
    expect(trimmed.validateSync()).toBeUndefined();
    expect(trimmed.name).toBe('Octocats');
    expect(trimmed.mascot).toBe('Mona');
  });
  it('requires activities to connect users, teams, types, minutes, points, and dates', () => {
    const activity = new Activity({});
    const error = activity.validateSync();
    expect(error?.errors.type).toBeDefined();
    expect(error?.errors.user).toBeDefined();
    expect(error?.errors.team).toBeDefined();
    expect(error?.errors.minutes).toBeDefined();
    expect(error?.errors.points).toBeDefined();
    expect(error?.errors.occurredAt).toBeDefined();
    const base = {
      user: new mongoose.Types.ObjectId(),
      team: new mongoose.Types.ObjectId(),
      type: ' run ',
      minutes: 30,
      points: 30,
      occurredAt: new Date(),
    };
    const valid = new Activity(base);
    expect(valid.validateSync()).toBeUndefined();
    expect(valid.type).toBe('run');
    expect(new Activity({ ...base, type: ' ' }).validateSync()?.errors.type).toBeDefined();
    for (const minutes of [0, -1]) {
      expect(new Activity({ ...base, minutes }).validateSync()?.errors.minutes).toBeDefined();
    }
    expect(new Activity({ ...base, points: -1 }).validateSync()?.errors.points).toBeDefined();
    expect(new Activity({ ...base, points: 0 }).validateSync()).toBeUndefined();
  });
  it('defines workout suggestions with focus, duration, and difficulty', () => {
    const workout = new Workout({ title: 'Intervals' });
    const error = workout.validateSync();
    expect(error?.errors.focus).toBeDefined();
    expect(error?.errors.minutes).toBeDefined();
    expect(error?.errors.difficulty).toBeDefined();
    const valid = new Workout({
      title: ' Intervals ',
      focus: ' endurance ',
      minutes: 30,
      difficulty: ' moderate ',
    });
    expect(valid.validateSync()).toBeUndefined();
    expect(valid.title).toBe('Intervals');
    expect(valid.focus).toBe('endurance');
    expect(valid.difficulty).toBe('moderate');
    expect(new Workout({ title: ' ', focus: 'endurance', minutes: 30, difficulty: 'moderate' }).validateSync()?.errors.title).toBeDefined();
    expect(new Workout({ title: 'Intervals', focus: ' ', minutes: 30, difficulty: 'moderate' }).validateSync()?.errors.focus).toBeDefined();
    expect(new Workout({ title: 'Intervals', focus: 'endurance', minutes: 30, difficulty: ' ' }).validateSync()?.errors.difficulty).toBeDefined();
    for (const minutes of [0, -1]) {
      expect(new Workout({ title: 'Intervals', focus: 'endurance', minutes, difficulty: 'moderate' }).validateSync()?.errors.minutes).toBeDefined();
    }
  });

  it('seeds representative data for all four capabilities idempotently', async () => {
    const mongo = await MongoMemoryServer.create();
    const previousUri = process.env.MONGODB_URI;
    process.env.MONGODB_URI = mongo.getUri();
    try {
      await mongoose.connect(mongo.getUri());
      const sentinelTeam = await Team.create({ name: 'Unrelated team', mascot: 'Keep', members: [] });
      const sentinelUser = await User.create({
        name: 'Unrelated user',
        email: 'unrelated@example.com',
        team: sentinelTeam._id,
        fitnessGoal: 'mobility',
      });
      await Team.updateOne({ _id: sentinelTeam._id }, { $addToSet: { members: sentinelUser._id } });
      const previousTeam = await Team.create({ name: 'Previous team', mascot: 'Mona', members: [] });
      const existingMona = await User.create({
        name: 'Mona',
        email: 'mona@example.com',
        team: previousTeam._id,
        fitnessGoal: 'endurance',
      });
      await Team.updateOne({ _id: previousTeam._id }, { $addToSet: { members: existingMona._id } });
      const sentinelActivity = await Activity.create({
        user: sentinelUser._id,
        team: sentinelTeam._id,
        type: 'walk',
        minutes: 10,
        points: 10,
        occurredAt: new Date('2026-01-01T12:00:00.000Z'),
      });
      const sentinelWorkout = await Workout.create({
        title: 'Unrelated workout',
        focus: 'mobility',
        minutes: 15,
        difficulty: 'easy',
      });
      await mongoose.disconnect();

      const counts = async () => {
        await mongoose.connect(mongo.getUri());
        const result = {
          users: await User.countDocuments(),
          teams: await Team.countDocuments(),
          activities: await Activity.countDocuments(),
          workouts: await Workout.countDocuments(),
        };
        await mongoose.disconnect();
        return result;
      };
      await seed();
      const first = await counts();
      expect(first.users).toBeGreaterThanOrEqual(3);
      expect(first.teams).toBeGreaterThanOrEqual(4);
      expect(first.activities).toBeGreaterThanOrEqual(3);
      expect(first.workouts).toBeGreaterThanOrEqual(3);
      await mongoose.connect(mongo.getUri());
      const seededMona = await User.findOne({ email: 'mona@example.com' });
      const seededHubot = await User.findOne({ email: 'hubot@example.com' });
      const seededCopilot = await User.findOne({ email: 'copilot@example.com' });
      const seededTeam = await Team.findOne({ name: 'Octocats' });
      const seededRobocats = await Team.findOne({ name: 'Robocats' });
      const seededCodecats = await Team.findOne({ name: 'Codecats' });
      const seededCopilotcats = await Team.findOne({ name: 'Copilotcats' });
      const retainedPreviousTeam = await Team.findById(previousTeam._id);
      expect(seededMona).toBeTruthy();
      expect(seededHubot).toBeTruthy();
      expect(seededCopilot).toBeTruthy();
      expect(seededTeam).toBeTruthy();
      expect(seededRobocats).toBeTruthy();
      expect(seededCodecats).toBeTruthy();
      expect(seededCopilotcats).toBeTruthy();
      expect(retainedPreviousTeam).toBeTruthy();
      if (!seededMona || !seededHubot || !seededCopilot || !seededTeam || !seededRobocats || !seededCodecats || !seededCopilotcats || !seededMona.team || !seededHubot.team || !seededCopilot.team || !retainedPreviousTeam) {
        throw new Error('Seed did not create linked representative fixtures');
      }
      expect(seededMona.team.toString()).toBe(seededTeam._id.toString());
      expect(seededHubot.team.toString()).toBe(seededRobocats._id.toString());
      expect(seededCopilot.team.toString()).toBe(seededCodecats._id.toString());
      expect(seededTeam.members.map((member) => member.toString())).toContain(seededMona._id.toString());
      expect(seededRobocats.members.map((member) => member.toString())).toContain(seededHubot._id.toString());
      expect(seededCodecats.members.map((member) => member.toString())).toContain(seededCopilot._id.toString());
      expect(retainedPreviousTeam.members.map((member) => member.toString())).not.toContain(seededMona._id.toString());
      expect(seededMona.fitnessGoal).toBe('endurance');
      expect(seededHubot.fitnessGoal).toBe('strength');
      expect(seededCopilot.fitnessGoal).toBe('mobility');
      expect(seededTeam.mascot).toBe('Mona');
      expect(seededRobocats.mascot).toBe('Hubot');
      expect(seededCodecats.mascot).toBe('Copilot');
      expect(seededCopilotcats.mascot).toBe('Agent');
      const run = await Activity.findOne({ user: seededMona._id, team: seededTeam._id, type: 'run' });
      const cycle = await Activity.findOne({ user: seededHubot._id, team: seededRobocats._id, type: 'cycle' });
      const strength = await Activity.findOne({ user: seededCopilot._id, team: seededCodecats._id, type: 'strength' });
      expect(run?.minutes).toBe(40);
      expect(run?.points).toBe(40);
      expect(cycle?.minutes).toBe(25);
      expect(cycle?.points).toBe(25);
      expect(strength?.minutes).toBe(20);
      expect(strength?.points).toBe(20);
      expect(await Workout.findOne({ title: 'Intervals', focus: 'endurance', minutes: 30, difficulty: 'moderate' })).toBeTruthy();
      expect(await Workout.findOne({ title: 'Strength Circuit', focus: 'strength', minutes: 30, difficulty: 'moderate' })).toBeTruthy();
      expect(await Workout.findOne({ title: 'Mobility Flow', focus: 'mobility', minutes: 20, difficulty: 'easy' })).toBeTruthy();
      expect(await User.exists({ _id: sentinelUser._id })).toBeTruthy();
      expect(await Team.exists({ _id: sentinelTeam._id })).toBeTruthy();
      expect(await Activity.exists({ _id: sentinelActivity._id })).toBeTruthy();
      expect(await Workout.exists({ _id: sentinelWorkout._id })).toBeTruthy();
      await mongoose.disconnect();
      await seed();
      expect(await counts()).toEqual(first);
    } finally {
      if (previousUri === undefined) delete process.env.MONGODB_URI;
      else process.env.MONGODB_URI = previousUri;
      await mongoose.disconnect();
      await mongo.stop();
    }
  }, 60_000);
});
