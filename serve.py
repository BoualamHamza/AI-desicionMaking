#!/usr/bin/env python3
"""
Simple HTTP server to serve the AI Algorithms Showcase UI
"""

import http.server
import socketserver
import webbrowser
import os
import sys

PORT = 8000

def main():
    # Change to the directory containing this script
    os.chdir(os.path.dirname(os.path.abspath(__file__)))
    
    # Check if index.html exists
    if not os.path.exists('index.html'):
        print("❌ Error: index.html not found!")
        print("Make sure you're running this script from the project root directory.")
        sys.exit(1)
    
    # Create server
    Handler = http.server.SimpleHTTPRequestHandler
    
    try:
        with socketserver.TCPServer(("", PORT), Handler) as httpd:
            print("🚀 AI Algorithms Showcase Server")
            print("=" * 40)
            print(f"📍 Server running at: http://localhost:{PORT}")
            print(f"📁 Serving files from: {os.getcwd()}")
            print("\n🌐 Opening browser automatically...")
            print("💡 Press Ctrl+C to stop the server")
            print("-" * 40)
            
            # Open browser
            webbrowser.open(f'http://localhost:{PORT}')
            
            # Start server
            httpd.serve_forever()
            
    except KeyboardInterrupt:
        print("\n\n👋 Server stopped. Goodbye!")
    except OSError as e:
        if e.errno == 48:  # Address already in use
            print(f"❌ Error: Port {PORT} is already in use!")
            print(f"💡 Try using a different port or stop the process using port {PORT}")
        else:
            print(f"❌ Error: {e}")
        sys.exit(1)

if __name__ == "__main__":
    main()