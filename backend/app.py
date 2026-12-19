import os
import sys

BASE_DIR = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, BASE_DIR)

from flask import Flask, jsonify, send_from_directory, make_response
from flask_cors import CORS
from flask_jwt_extended import JWTManager
from config.settings import Config
from config.db import init_db, get_db
from middleware.errors import register_error_handlers
from routes.auth import auth_bp
from routes.users import users_bp
from routes.residents import residents_bp
from routes.medications import medications_bp
from routes.schedules import schedules_bp
from routes.checklist import checklist_bp
from routes.administration import administration_bp
from routes.doctors import doctors_bp
from routes.emergency import emergency_bp
from routes.reports import reports_bp
from routes.medical_reports import medical_reports_bp
from routes.notifications import notifications_bp
from routes.settings import settings_bp


def _resolve_dist_dir():
    """Locate built React frontend in Docker (./dist) or local monorepo (../frontend/dist)."""
    candidates = [
        os.path.join(BASE_DIR, "dist"),
        os.path.abspath(os.path.join(BASE_DIR, "..", "frontend", "dist")),
    ]
    for path in candidates:
        if os.path.isdir(path) and os.path.isfile(os.path.join(path, "index.html")):
            return path
    return candidates[0]


def create_app(mongo_client=None, db_name=None):
    dist_dir = _resolve_dist_dir()
    app = Flask(__name__, static_folder=None)

    if mongo_client is None:
        Config.validate_required()

    app.config["JWT_SECRET_KEY"] = Config.JWT_SECRET_KEY or "eldercare-test-jwt-secret"
    app.config["JWT_ERROR_MESSAGE_KEY"] = "error"
    app.config["MAX_CONTENT_LENGTH"] = (Config.MAX_REPORT_FILE_MB * 5 + 2) * 1024 * 1024

    if not Config.IS_PRODUCTION:
        CORS(
            app,
            resources={r"/api/*": {"origins": "*"}},
            allow_headers=["Content-Type", "Authorization"],
            methods=["GET", "POST", "PUT", "DELETE", "OPTIONS"],
        )

    jwt = JWTManager(app)

    @jwt.unauthorized_loader
    def missing_token(_reason):
        return jsonify({"error": "Authentication required."}), 401

    @jwt.invalid_token_loader
    def invalid_token(_reason):
        return jsonify({"error": "Invalid or malformed token. Please log in again."}), 401

    @jwt.expired_token_loader
    def expired_token(_header, _payload):
        return jsonify({"error": "Your session has expired. Please log in again."}), 401

    if mongo_client is not None:
        init_db(mongo_client=mongo_client, db_name=db_name or "eldercare_test")
    else:
        try:
            init_db()
        except Exception as exc:
            app.logger.warning("MongoDB initial index setup deferred: %s", exc)

    register_error_handlers(app)

    app.register_blueprint(auth_bp, url_prefix="/api/auth")
    app.register_blueprint(users_bp, url_prefix="/api/users")
    app.register_blueprint(residents_bp, url_prefix="/api/residents")
    app.register_blueprint(medications_bp, url_prefix="/api/medications")
    app.register_blueprint(schedules_bp, url_prefix="/api/schedules")
    app.register_blueprint(checklist_bp, url_prefix="/api/checklist")
    app.register_blueprint(administration_bp, url_prefix="/api/administration")
    app.register_blueprint(doctors_bp, url_prefix="/api/doctors")
    app.register_blueprint(emergency_bp, url_prefix="/api/emergency")
    app.register_blueprint(reports_bp, url_prefix="/api/reports")
    app.register_blueprint(medical_reports_bp, url_prefix="/api/reports/medical")
    app.register_blueprint(notifications_bp, url_prefix="/api/notifications")
    app.register_blueprint(settings_bp, url_prefix="/api/settings")

    @app.route("/api/health", methods=["GET"])
    def health():
        try:
            get_db().command("ping")
            return jsonify(
                {
                    "status": "ok",
                    "service": "ElderCare API",
                    "database": "connected",
                    "timezone": Config.TIMEZONE,
                }
            ), 200
        except Exception as exc:
            app.logger.error("Health check MongoDB ping failed: %s", exc)
            return jsonify({"status": "error", "database": "unreachable"}), 503

    @app.route("/api/<path:_unknown>", methods=["GET", "POST", "PUT", "DELETE", "PATCH"])
    def api_not_found(_unknown):
        return jsonify({"error": "API endpoint not found."}), 404

    @app.route("/", defaults={"path": ""})
    @app.route("/<path:path>")
    def serve_spa(path):
        if path.startswith("api/") or path == "api":
            return jsonify({"error": "API endpoint not found."}), 404

        if os.path.isdir(dist_dir):
            safe_target = os.path.normpath(os.path.join(dist_dir, path))
            if (
                path
                and safe_target.startswith(os.path.abspath(dist_dir))
                and os.path.isfile(safe_target)
            ):
                resp = make_response(send_from_directory(dist_dir, path))
                if path.startswith("assets/"):
                    resp.headers["Cache-Control"] = "public, max-age=31536000, immutable"
                else:
                    resp.headers["Cache-Control"] = "public, max-age=3600"
                return resp

            index_path = os.path.join(dist_dir, "index.html")
            if os.path.isfile(index_path):
                resp = make_response(send_from_directory(dist_dir, "index.html"))
                resp.headers["Cache-Control"] = "no-cache, no-store, must-revalidate"
                return resp

        return jsonify({"error": "Frontend build not found. Run 'npm run build' in frontend/."}), 404

    return app


# Expose WSGI app for gunicorn (`gunicorn app:app`) when not imported solely by pytest
if not os.getenv("PYTEST_CURRENT_TEST"):
    app = create_app()


if __name__ == "__main__":
    app.run(host="0.0.0.0", port=Config.PORT, debug=Config.DEBUG)
