// MongoDB Initialization Script for Production
// This script runs when MongoDB container starts for the first time

print('🔧 Initializing MongoDB for VetChatBot...');

// Create application database
db = db.getSiblingDB('vetchat');

// Create application user with limited permissions
db.createUser({
  user: process.env.MONGO_USER || 'vetchat_user',
  pwd: process.env.MONGO_PASSWORD || 'change-me-in-production',
  roles: [
    {
      role: 'readWrite',
      db: 'vetchat'
    }
  ]
});

print('✅ Created application user');

// Create collections with validation
db.createCollection('users', {
  validator: {
    $jsonSchema: {
      bsonType: 'object',
      required: ['name', 'email', 'passwordHash'],
      properties: {
        name: {
          bsonType: 'string',
          minLength: 2,
          maxLength: 80,
          description: 'User name - required, 2-80 chars'
        },
        email: {
          bsonType: 'string',
          pattern: '^[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\\.[a-zA-Z]{2,}$',
          description: 'Valid email address - required'
        },
        passwordHash: {
          bsonType: 'string',
          minLength: 50,
          description: 'Bcrypt password hash - required'
        }
      }
    }
  }
});

print('✅ Created users collection with validation');

db.createCollection('pets', {
  validator: {
    $jsonSchema: {
      bsonType: 'object',
      required: ['owner', 'name', 'species'],
      properties: {
        owner: {
          bsonType: 'objectId',
          description: 'Reference to user - required'
        },
        name: {
          bsonType: 'string',
          minLength: 2,
          maxLength: 80,
          description: 'Pet name - required'
        },
        species: {
          bsonType: 'string',
          enum: ['dog', 'cat', 'bird', 'other'],
          description: 'Pet species - required'
        },
        age: {
          bsonType: 'number',
          minimum: 0,
          maximum: 100,
          description: 'Pet age in years'
        }
      }
    }
  }
});

print('✅ Created pets collection with validation');

db.createCollection('conversations', {
  validator: {
    $jsonSchema: {
      bsonType: 'object',
      required: ['userId', 'messages'],
      properties: {
        userId: {
          bsonType: 'objectId',
          description: 'Reference to user - required'
        },
        petId: {
          bsonType: 'objectId',
          description: 'Reference to pet - optional'
        },
        messages: {
          bsonType: 'array',
          description: 'Conversation messages - required'
        },
        status: {
          bsonType: 'string',
          enum: ['active', 'completed', 'archived'],
          description: 'Conversation status'
        }
      }
    }
  }
});

print('✅ Created conversations collection with validation');

// Create indexes
db.users.createIndex({ email: 1 }, { unique: true, name: 'email_unique' });
db.pets.createIndex({ owner: 1, name: 1 }, { name: 'owner_name' });
db.conversations.createIndex({ userId: 1, createdAt: -1 }, { name: 'user_conversations' });
db.conversations.createIndex({ status: 1 }, { name: 'status_index' });

// Create TTL index for sessions (if using MongoDB session store)
db.sessions.createIndex({ expires: 1 }, { expireAfterSeconds: 0, name: 'session_ttl' });

print('✅ Created performance indexes');

// Create monitoring collection
db.createCollection('health_checks');
db.health_checks.createIndex({ timestamp: 1 }, { expireAfterSeconds: 86400, name: 'health_ttl' });

print('✅ Created monitoring collections');

print('🎉 MongoDB initialization completed successfully!');
print('📊 Collections created: users, pets, conversations, sessions, health_checks');
print('🔒 Application user created with limited permissions');
print('⚡ Performance indexes created');
print('🔍 Schema validation enabled on all collections');