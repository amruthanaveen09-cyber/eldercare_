from flask import jsonify
from werkzeug.exceptions import HTTPException
from pymongo.errors import DuplicateKeyError, ServerSelectionTimeoutError


def register_error_handlers(app):
    @app.errorhandler(400)
    def bad_request(e):
        msg = getattr(e, "description", "Bad request.")
        return jsonify({"error": msg}), 400

    @app.errorhandler(401)
    def unauthorized(e):
        return jsonify({"error": "Authentication required."}), 401

    @app.errorhandler(403)
    def forbidden(e):
        return jsonify({"error": "You do not have permission to access this resource."}), 403

    @app.errorhandler(404)
    def not_found(e):
        return jsonify({"error": "Resource not found."}), 404

    @app.errorhandler(409)
    def conflict(e):
        msg = getattr(e, "description", "Resource conflict.")
        return jsonify({"error": msg}), 409

    @app.errorhandler(413)
    def payload_too_large(_e):
        return jsonify({"error": "Uploaded file(s) exceed the maximum allowed size."}), 413

    @app.errorhandler(415)
    def unsupported_media(_e):
        return jsonify({"error": "Unsupported file type. Only PDF, JPG, JPEG, and PNG are allowed."}), 415

    @app.errorhandler(DuplicateKeyError)
    def handle_duplicate(_e):
        return jsonify({"error": "A record with the same unique key already exists."}), 409

    @app.errorhandler(ServerSelectionTimeoutError)
    def handle_db_unavailable(_e):
        return jsonify({"error": "Database is currently unreachable. Please check MongoDB connection."}), 503

    @app.errorhandler(HTTPException)
    def handle_http(e):
        return jsonify({"error": e.description or e.name}), e.code

    @app.errorhandler(Exception)
    def handle_generic(e):
        app.logger.exception("Unhandled error: %s", e)
        return jsonify({"error": "An unexpected server error occurred."}), 500
