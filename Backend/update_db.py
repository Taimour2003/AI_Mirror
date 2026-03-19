import sqlite3

def add_column():
    conn = sqlite3.connect('db.sqlite3')
    try:
        conn.execute('ALTER TABLE messages ADD COLUMN is_summarized INTEGER DEFAULT 0;')
        conn.commit()
        print("✅ Column 'is_summarized' added successfully to 'messages' table.")
    except sqlite3.OperationalError as e:
        if "duplicate column name" in str(e).lower():
            print("ℹ️ Column 'is_summarized' already exists.")
        else:
            print(f"❌ Error altering table: {e}")
    finally:
        conn.close()

if __name__ == '__main__':
    add_column()
