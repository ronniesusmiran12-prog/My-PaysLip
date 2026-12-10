<?php
require_once __DIR__ . '/config.php';
if (session_status() !== PHP_SESSION_ACTIVE) {
    session_set_cookie_params(['httponly'=>true, 'secure'=>!empty($_SERVER['HTTPS']), 'samesite'=>'Lax']);
    session_start();
}
function h($v): string { return htmlspecialchars((string)$v, ENT_QUOTES, 'UTF-8'); }
function format_time_12h($value): string {
    $time = substr((string)$value, 0, 8);
    if (!preg_match('/^([01]\d|2[0-3]):([0-5]\d)(?::[0-5]\d)?$/', $time, $matches)) return (string)$value;
    $hour = (int)$matches[1];
    return ($hour % 12 ?: 12) . ':' . $matches[2] . ' ' . ($hour < 12 ? 'AM' : 'PM');
}
function current_user(): ?array {
    if (empty($_SESSION['user_id'])) return null;
    $q = db()->prepare('SELECT id,full_name,email,profile_photo,daily_rate,paid_hours,break_hours,duty_start,duty_end,rest_day FROM users WHERE id=?');
    $q->execute([$_SESSION['user_id']]);
    return $q->fetch() ?: null;
}
function require_login(): array {
    $u = current_user();
    if (!$u) { header('Location: login.php'); exit; }
    return $u;
}
function csrf_token(): string {
    if (empty($_SESSION['csrf'])) $_SESSION['csrf'] = bin2hex(random_bytes(32));
    return $_SESSION['csrf'];
}
function verify_csrf(): void {
    $token = $_SERVER['HTTP_X_CSRF_TOKEN'] ?? ($_POST['csrf'] ?? '');
    if (!$token || !hash_equals(csrf_token(), $token)) {
        http_response_code(403); exit('Invalid security token. Refresh the page.');
    }
}
function json_input(): array {
    $d = json_decode(file_get_contents('php://input'), true);
    return is_array($d) ? $d : [];
}
function json_out($data, int $status=200): void {
    http_response_code($status); header('Content-Type: application/json; charset=utf-8');
    echo json_encode($data); exit;
}
