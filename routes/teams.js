import express from 'express';
import Team from '../Models/teamModel.js';
import User from '../Models/userModel.js';
import { adminAuth, userAuth } from '../middleware/auth.js';

const router = express.Router();

// Create a new team
router.post('/create', adminAuth, async (req, res) => {
  try {
    const { name, description, memberIds } = req.body;

    // Validation
    if (!name || name.trim().length === 0) {
      return res.status(400).json({ error: 'Team name is required' });
    }

    // Check if team with this name already exists
    const existingTeam = await Team.findOne({ name: name.trim() });
    if (existingTeam) {
      return res.status(400).json({ error: 'Team with this name already exists' });
    }

    // Validate member IDs
    let validMemberIds = [];
    if (memberIds && Array.isArray(memberIds) && memberIds.length > 0) {
      const users = await User.find({ _id: { $in: memberIds }, isActive: true });
      validMemberIds = users.map(u => u._id);

      if (users.length !== memberIds.length) {
        return res.status(400).json({ error: 'Some user IDs are invalid or inactive' });
      }
    }

    // Create new team
    const team = new Team({
      name: name.trim(),
      description: description || '',
      createdBy: req.user._id,
      members: validMemberIds.map(userId => ({
        user_id: userId,
        addedAt: new Date()
      })),
      membersCount: validMemberIds.length
    });

    await team.save();
    
    // Populate the response
    await team.populate('createdBy', 'name email');
    await team.populate('members.user_id', 'name email roll_no department');

    res.status(201).json({
      message: 'Team created successfully',
      team: team
    });
  } catch (error) {
    console.error('Error creating team:', error);
    res.status(500).json({ error: 'Internal server error' });
  }
});

// Get all teams
router.get('/all', userAuth, async (req, res) => {
  try {
    const teams = await Team.find({ isActive: true })
      .populate('createdBy', 'name email')
      .populate('members.user_id', 'name email roll_no department')
      .sort({ createdAt: -1 });

    res.json({
      teams: teams,
      count: teams.length
    });
  } catch (error) {
    console.error('Error fetching teams:', error);
    res.status(500).json({ error: 'Internal server error' });
  }
});

// Get teams created by the current user (admin)
router.get('/my-teams', adminAuth, async (req, res) => {
  try {
    const teams = await Team.find({ createdBy: req.user._id, isActive: true })
      .populate('members.user_id', 'name email roll_no department')
      .sort({ createdAt: -1 });

    res.json({
      teams: teams,
      count: teams.length
    });
  } catch (error) {
    console.error('Error fetching teams:', error);
    res.status(500).json({ error: 'Internal server error' });
  }
});

// Get a specific team with members
router.get('/:teamId', userAuth, async (req, res) => {
  try {
    const team = await Team.findById(req.params.teamId)
      .populate('createdBy', 'name email')
      .populate('members.user_id', 'name email roll_no department studentId qr_code_data');

    if (!team) {
      return res.status(404).json({ error: 'Team not found' });
    }

    res.json({
      team: team
    });
  } catch (error) {
    console.error('Error fetching team:', error);
    res.status(500).json({ error: 'Internal server error' });
  }
});

// Add users to a team
router.post('/:teamId/add-members', adminAuth, async (req, res) => {
  try {
    const { memberIds } = req.body;
    const teamId = req.params.teamId;

    // Validation
    if (!Array.isArray(memberIds) || memberIds.length === 0) {
      return res.status(400).json({ error: 'Member IDs must be a non-empty array' });
    }

    // Check if team exists
    const team = await Team.findById(teamId);
    if (!team) {
      return res.status(404).json({ error: 'Team not found' });
    }

    // Verify user is team creator (admin)
    if (team.createdBy.toString() !== req.user._id.toString()) {
      return res.status(403).json({ error: 'You do not have permission to modify this team' });
    }

    // Validate member IDs
    const users = await User.find({ _id: { $in: memberIds }, isActive: true });
    if (users.length !== memberIds.length) {
      return res.status(400).json({ error: 'Some user IDs are invalid or inactive' });
    }

    // Add members to team
    await team.addMembers(memberIds);
    
    // Populate and return
    await team.populate('members.user_id', 'name email roll_no department');

    res.json({
      message: 'Members added successfully',
      team: team
    });
  } catch (error) {
    console.error('Error adding members to team:', error);
    res.status(500).json({ error: 'Internal server error' });
  }
});

// Remove member from team
router.delete('/:teamId/members/:memberId', adminAuth, async (req, res) => {
  try {
    const { teamId, memberId } = req.params;

    // Check if team exists
    const team = await Team.findById(teamId);
    if (!team) {
      return res.status(404).json({ error: 'Team not found' });
    }

    // Verify user is team creator (admin)
    if (team.createdBy.toString() !== req.user._id.toString()) {
      return res.status(403).json({ error: 'You do not have permission to modify this team' });
    }

    // Remove member
    await team.removeMember(memberId);
    
    // Populate and return
    await team.populate('members.user_id', 'name email roll_no department');

    res.json({
      message: 'Member removed successfully',
      team: team
    });
  } catch (error) {
    console.error('Error removing member from team:', error);
    res.status(500).json({ error: 'Internal server error' });
  }
});

// Update team details
router.put('/:teamId', adminAuth, async (req, res) => {
  try {
    const { name, description } = req.body;
    const teamId = req.params.teamId;

    // Check if team exists
    const team = await Team.findById(teamId);
    if (!team) {
      return res.status(404).json({ error: 'Team not found' });
    }

    // Verify user is team creator (admin)
    if (team.createdBy.toString() !== req.user._id.toString()) {
      return res.status(403).json({ error: 'You do not have permission to modify this team' });
    }

    // Update team
    if (name && name.trim().length > 0) {
      // Check if new name already exists (excluding current team)
      const existingTeam = await Team.findOne({ 
        name: name.trim(), 
        _id: { $ne: teamId } 
      });
      if (existingTeam) {
        return res.status(400).json({ error: 'Team with this name already exists' });
      }
      team.name = name.trim();
    }

    if (description) {
      team.description = description;
    }

    await team.save();
    
    await team.populate('members.user_id', 'name email roll_no department');

    res.json({
      message: 'Team updated successfully',
      team: team
    });
  } catch (error) {
    console.error('Error updating team:', error);
    res.status(500).json({ error: 'Internal server error' });
  }
});

// Delete team (soft delete - mark as inactive)
router.delete('/:teamId', adminAuth, async (req, res) => {
  try {
    const teamId = req.params.teamId;

    // Check if team exists
    const team = await Team.findById(teamId);
    if (!team) {
      return res.status(404).json({ error: 'Team not found' });
    }

    // Verify user is team creator (admin)
    if (team.createdBy.toString() !== req.user._id.toString()) {
      return res.status(403).json({ error: 'You do not have permission to delete this team' });
    }

    // Soft delete
    team.isActive = false;
    await team.save();

    res.json({
      message: 'Team deleted successfully'
    });
  } catch (error) {
    console.error('Error deleting team:', error);
    res.status(500).json({ error: 'Internal server error' });
  }
});

// Get team members for attendance marking
router.get('/:teamId/members', userAuth, async (req, res) => {
  try {
    const team = await Team.findById(req.params.teamId)
      .populate('members.user_id', 'name email roll_no department studentId _id');

    if (!team) {
      return res.status(404).json({ error: 'Team not found' });
    }

    res.json({
      members: team.members,
      teamName: team.name
    });
  } catch (error) {
    console.error('Error fetching team members:', error);
    res.status(500).json({ error: 'Internal server error' });
  }
});

export default router;
