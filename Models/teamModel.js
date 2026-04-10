import mongoose from 'mongoose';

const teamSchema = new mongoose.Schema({
  name: {
    type: String,
    required: true,
    trim: true,
    maxlength: 100,
    unique: true
  },
  description: {
    type: String,
    trim: true,
    maxlength: 500
  },
  createdBy: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User',
    required: true
  },
  members: [
    {
      user_id: {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'User',
        required: true
      },
      addedAt: {
        type: Date,
        default: Date.now
      }
    }
  ],
  membersCount: {
    type: Number,
    default: 0
  },
  isActive: {
    type: Boolean,
    default: true
  }
}, {
  timestamps: true
});

// Indexes for better query performance
teamSchema.index({ createdBy: 1 });
teamSchema.index({ isActive: 1 });
teamSchema.index({ 'members.user_id': 1 });
teamSchema.index({ 'createdAt': -1 });

// Method to add members to team
teamSchema.methods.addMembers = async function(userIds) {
  // Filter out users already in the team
  const existingMembers = this.members.map(m => m.user_id.toString());
  const newUserIds = userIds.filter(id => !existingMembers.includes(id.toString()));
  
  // Add new members
  newUserIds.forEach(userId => {
    this.members.push({
      user_id: userId,
      addedAt: new Date()
    });
  });
  
  // Update members count
  this.membersCount = this.members.length;
  return this.save();
};

// Method to remove member from team
teamSchema.methods.removeMember = async function(userId) {
  this.members = this.members.filter(m => m.user_id.toString() !== userId.toString());
  this.membersCount = this.members.length;
  return this.save();
};

// Method to get populated members
teamSchema.methods.getPopulatedMembers = async function() {
  await this.populate('members.user_id', 'name email roll_no department studentId');
  return this.members;
};

const Team = mongoose.model('Team', teamSchema);
export default Team;
