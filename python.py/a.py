import math
import sys
import pygame

pygame.init()

# Screen settings
WIDTH, HEIGHT = 1000, 620
FPS = 60

screen = pygame.display.set_mode((WIDTH, HEIGHT))
pygame.display.set_caption("2D Arcade Football - Python Pygame")
clock = pygame.time.Clock()

# Fonts
font_large = pygame.font.SysFont("arial", 36, bold=True)
font_med = pygame.font.SysFont("arial", 22, bold=True)
font_small = pygame.font.SysFont("arial", 16)

# Colors
GRASS_LIGHT = (46, 139, 87)
GRASS_DARK = (39, 122, 75)
WHITE = (245, 245, 245)
RED_TEAM = (220, 53, 69)
BLUE_TEAM = (30, 144, 255)
BLACK = (20, 20, 20)
GOLD = (255, 215, 0)
HUD_BG = (24, 28, 36)

# Pitch bounds
PITCH_LEFT, PITCH_RIGHT = 60, WIDTH - 60
PITCH_TOP, PITCH_BOTTOM = 85, HEIGHT - 40
PITCH_W = PITCH_RIGHT - PITCH_LEFT
PITCH_H = PITCH_BOTTOM - PITCH_TOP
PITCH_CENTER_X = (PITCH_LEFT + PITCH_RIGHT) // 2
PITCH_CENTER_Y = (PITCH_TOP + PITCH_BOTTOM) // 2

# Goal settings
GOAL_WIDTH = 34
GOAL_HEIGHT = 130
GOAL_TOP = PITCH_CENTER_Y - GOAL_HEIGHT // 2
GOAL_BOTTOM = PITCH_CENTER_Y + GOAL_HEIGHT // 2


class Player:
    def __init__(self, x, y, color, radius=18, speed=4.4, is_ai=False):
        self.x = float(x)
        self.y = float(y)
        self.vx = 0.0
        self.vy = 0.0
        self.color = color
        self.radius = radius
        self.speed = speed
        self.is_ai = is_ai
        self.facing_x = 1.0 if not is_ai else -1.0
        self.facing_y = 0.0
        self.kick_cooldown = 0

    def reset(self, x, y):
        self.x = float(x)
        self.y = float(y)
        self.vx = 0.0
        self.vy = 0.0
        self.kick_cooldown = 0

    def update_player(self, keys):
        dx, dy = 0.0, 0.0
        if keys[pygame.K_w] or keys[pygame.K_UP]:
            dy -= 1.0
        if keys[pygame.K_s] or keys[pygame.K_DOWN]:
            dy += 1.0
        if keys[pygame.K_a] or keys[pygame.K_LEFT]:
            dx -= 1.0
        if keys[pygame.K_d] or keys[pygame.K_RIGHT]:
            dx += 1.0

        if dx != 0.0 and dy != 0.0:
            inv = 1.0 / math.sqrt(2.0)
            dx *= inv
            dy *= inv

        self.vx = dx * self.speed
        self.vy = dy * self.speed

        if dx != 0.0 or dy != 0.0:
            self.facing_x = dx
            self.facing_y = dy

        self.x += self.vx
        self.y += self.vy
        self._clamp_to_pitch()

        if self.kick_cooldown > 0:
            self.kick_cooldown -= 1

    def update_ai(self, ball):
        # Move toward ball, while defending right side somewhat
        target_x = ball.x + 18
        target_y = ball.y

        # Prevent AI from camping inside player's goal
        target_x = max(PITCH_CENTER_X - 90, min(PITCH_RIGHT - 35, target_x))

        dx = target_x - self.x
        dy = target_y - self.y
        dist = math.hypot(dx, dy)

        if dist > 4:
            self.vx = (dx / dist) * (self.speed * 0.84)
            self.vy = (dy / dist) * (self.speed * 0.84)
            self.facing_x = dx / dist
            self.facing_y = dy / dist
        else:
            self.vx *= 0.8
            self.vy *= 0.8

        self.x += self.vx
        self.y += self.vy
        self._clamp_to_pitch()

        if self.kick_cooldown > 0:
            self.kick_cooldown -= 1

    def _clamp_to_pitch(self):
        self.x = max(PITCH_LEFT + self.radius, min(PITCH_RIGHT - self.radius, self.x))
        self.y = max(PITCH_TOP + self.radius, min(PITCH_BOTTOM - self.radius, self.y))

    def draw(self, surface):
        # Shadow
        pygame.draw.circle(surface, (20, 60, 38), (int(self.x + 3), int(self.y + 4)), self.radius)
        # Body
        pygame.draw.circle(surface, self.color, (int(self.x), int(self.y)), self.radius)
        pygame.draw.circle(surface, WHITE, (int(self.x), int(self.y)), self.radius, 2)

        # Direction indicator
        dir_x = self.x + self.facing_x * (self.radius - 4)
        dir_y = self.y + self.facing_y * (self.radius - 4)
        pygame.draw.circle(surface, WHITE, (int(dir_x), int(dir_y)), 4)

        if not self.is_ai:
            tag = font_small.render("P1", True, WHITE)
            surface.blit(tag, (int(self.x) - 9, int(self.y) - 28))


class Ball:
    def __init__(self, x, y, radius=11):
        self.x = float(x)
        self.y = float(y)
        self.vx = 0.0
        self.vy = 0.0
        self.radius = radius
        self.friction = 0.985

    def reset(self):
        self.x = float(PITCH_CENTER_X)
        self.y = float(PITCH_CENTER_Y)
        self.vx = 0.0
        self.vy = 0.0

    def update(self):
        self.x += self.vx
        self.y += self.vy
        self.vx *= self.friction
        self.vy *= self.friction

        if math.hypot(self.vx, self.vy) < 0.05:
            self.vx = 0.0
            self.vy = 0.0

        # Top and bottom touchlines
        if self.y - self.radius < PITCH_TOP:
            self.y = PITCH_TOP + self.radius
            self.vy = abs(self.vy) * 0.85
        elif self.y + self.radius > PITCH_BOTTOM:
            self.y = PITCH_BOTTOM - self.radius
            self.vy = -abs(self.vy) * 0.85

        # Left and right goal lines (allow entry into goal mouth)
        in_goal_y = (self.y - self.radius > GOAL_TOP) and (self.y + self.radius < GOAL_BOTTOM)

        if not in_goal_y:
            if self.x - self.radius < PITCH_LEFT:
                self.x = PITCH_LEFT + self.radius
                self.vx = abs(self.vx) * 0.85
            elif self.x + self.radius > PITCH_RIGHT:
                self.x = PITCH_RIGHT - self.radius
                self.vx = -abs(self.vx) * 0.85
        else:
            # Back of net bounce
            if self.x - self.radius < PITCH_LEFT - GOAL_WIDTH:
                self.x = PITCH_LEFT - GOAL_WIDTH + self.radius
                self.vx = abs(self.vx) * 0.4
            elif self.x + self.radius > PITCH_RIGHT + GOAL_WIDTH:
                self.x = PITCH_RIGHT + GOAL_WIDTH - self.radius
                self.vx = -abs(self.vx) * 0.4

    def check_goal(self):
        # Left goal = Blue AI scores
        if self.x + self.radius < PITCH_LEFT and GOAL_TOP < self.y < GOAL_BOTTOM:
            return "BLUE"
        # Right goal = Red Player 1 scores
        if self.x - self.radius > PITCH_RIGHT and GOAL_TOP < self.y < GOAL_BOTTOM:
            return "RED"
        return None

    def draw(self, surface):
        pygame.draw.circle(surface, (18, 52, 33), (int(self.x + 2), int(self.y + 3)), self.radius)
        pygame.draw.circle(surface, WHITE, (int(self.x), int(self.y)), self.radius)
        pygame.draw.circle(surface, BLACK, (int(self.x), int(self.y)), self.radius, 2)
        pygame.draw.circle(surface, BLACK, (int(self.x), int(self.y)), 4)


def handle_player_ball_collision(player, ball, kick_pressed=False):
    dx = ball.x - player.x
    dy = ball.y - player.y
    dist = math.hypot(dx, dy)
    min_dist = player.radius + ball.radius

    if dist < min_dist and dist > 0:
        nx = dx / dist
        ny = dy / dist

        # Separate ball from player
        overlap = min_dist - dist
        ball.x += nx * overlap
        ball.y += ny * overlap

        if kick_pressed and player.kick_cooldown == 0:
            # Strong directional shot
            shot_x = player.facing_x if (player.facing_x != 0 or player.facing_y != 0) else nx
            shot_y = player.facing_y if (player.facing_x != 0 or player.facing_y != 0) else ny
            power = 12.5
            ball.vx = shot_x * power + player.vx * 0.4
            ball.vy = shot_y * power + player.vy * 0.4
            player.kick_cooldown = 18
        else:
            # Soft dribble / touch
            ball.vx = nx * 4.2 + player.vx * 0.85
            ball.vy = ny * 4.2 + player.vy * 0.85

            # AI occasionally clears/shoots toward player's goal
            if player.is_ai and player.kick_cooldown == 0 and player.x < ball.x:
                to_goal_x = PITCH_LEFT - ball.x
                to_goal_y = PITCH_CENTER_Y - ball.y
                g_dist = math.hypot(to_goal_x, to_goal_y) or 1
                ball.vx = (to_goal_x / g_dist) * 8.5
                ball.vy = (to_goal_y / g_dist) * 8.5
                player.kick_cooldown = 25


def draw_pitch(surface):
    # Top HUD bar
    pygame.draw.rect(surface, HUD_BG, (0, 0, WIDTH, 65))
    pygame.draw.line(surface, (60, 70, 85), (0, 65), (WIDTH, 65), 2)

    # Grass stripes
    stripe_count = 10
    stripe_w = PITCH_W / stripe_count
    for i in range(stripe_count):
        color = GRASS_LIGHT if i % 2 == 0 else GRASS_DARK
        x = PITCH_LEFT + i * stripe_w
        pygame.draw.rect(surface, color, (x, PITCH_TOP, stripe_w + 1, PITCH_H))

    # Outer boundary
    pygame.draw.rect(surface, WHITE, (PITCH_LEFT, PITCH_TOP, PITCH_W, PITCH_H), 3)

    # Halfway line & center circle
    pygame.draw.line(surface, WHITE, (PITCH_CENTER_X, PITCH_TOP), (PITCH_CENTER_X, PITCH_BOTTOM), 3)
    pygame.draw.circle(surface, WHITE, (PITCH_CENTER_X, PITCH_CENTER_Y), 75, 3)
    pygame.draw.circle(surface, WHITE, (PITCH_CENTER_X, PITCH_CENTER_Y), 5)

    # Left & Right penalty boxes
    box_w, box_h = 115, 250
    pygame.draw.rect(surface, WHITE, (PITCH_LEFT, PITCH_CENTER_Y - box_h // 2, box_w, box_h), 3)
    pygame.draw.rect(surface, WHITE, (PITCH_RIGHT - box_w, PITCH_CENTER_Y - box_h // 2, box_w, box_h), 3)

    # Goal nets (visual)
    pygame.draw.rect(surface, (230, 230, 230), (PITCH_LEFT - GOAL_WIDTH, GOAL_TOP, GOAL_WIDTH, GOAL_HEIGHT), 3)
    pygame.draw.rect(surface, (230, 230, 230), (PITCH_RIGHT, GOAL_TOP, GOAL_WIDTH, GOAL_HEIGHT), 3)


def draw_hud(surface, red_score, blue_score, time_left, banner_text):
    score_str = f"RED (P1)   {red_score}  -  {blue_score}   BLUE (AI)"
    score_surf = font_med.render(score_str, True, WHITE)
    surface.blit(score_surf, (WIDTH // 2 - score_surf.get_width() // 2, 18))

    mins = max(0, int(time_left)) // 60
    secs = max(0, int(time_left)) % 60
    time_surf = font_med.render(f"TIME  {mins:02d}:{secs:02d}", True, GOLD)
    surface.blit(time_surf, (25, 18))

    ctrl_surf = font_small.render("WASD/Arrows: Move | SPACE: Kick | R: Reset", True, (190, 200, 215))
    surface.blit(ctrl_surf, (WIDTH - ctrl_surf.get_width() - 20, 22))

    if banner_text:
        overlay = pygame.Surface((WIDTH, 90), pygame.SRCALPHA)
        overlay.fill((0, 0, 0, 165))
        surface.blit(overlay, (0, HEIGHT // 2 - 45))
        txt = font_large.render(banner_text, True, GOLD)
        surface.blit(txt, (WIDTH // 2 - txt.get_width() // 2, HEIGHT // 2 - txt.get_height() // 2))


def main():
    red_player = Player(PITCH_LEFT + 180, PITCH_CENTER_Y, RED_TEAM, speed=4.6, is_ai=False)
    blue_ai = Player(PITCH_RIGHT - 180, PITCH_CENTER_Y, BLUE_TEAM, speed=4.4, is_ai=True)
    ball = Ball(PITCH_CENTER_X, PITCH_CENTER_Y)

    red_score = 0
    blue_score = 0
    match_duration = 90.0  # seconds
    time_left = match_duration

    goal_pause_timer = 0.0
    banner_text = ""
    game_over = False

    while True:
        dt = clock.tick(FPS) / 1000.0
        kick_pressed = False

        for event in pygame.event.get():
            if event.type == pygame.QUIT:
                pygame.quit()
                sys.exit()
            if event.type == pygame.KEYDOWN:
                if event.key == pygame.K_SPACE:
                    kick_pressed = True
                if event.key == pygame.K_r:
                    red_score = 0
                    blue_score = 0
                    time_left = match_duration
                    goal_pause_timer = 0.0
                    banner_text = ""
                    game_over = False
                    red_player.reset(PITCH_LEFT + 180, PITCH_CENTER_Y)
                    blue_ai.reset(PITCH_RIGHT - 180, PITCH_CENTER_Y)
                    ball.reset()

        keys = pygame.key.get_pressed()

        if not game_over:
            if goal_pause_timer > 0:
                goal_pause_timer -= dt
                if goal_pause_timer <= 0:
                    banner_text = ""
                    red_player.reset(PITCH_LEFT + 180, PITCH_CENTER_Y)
                    blue_ai.reset(PITCH_RIGHT - 180, PITCH_CENTER_Y)
                    ball.reset()
            else:
                time_left -= dt
                if time_left <= 0:
                    time_left = 0
                    game_over = True
                    if red_score > blue_score:
                        banner_text = "FULL TIME - RED (P1) WINS! (Press R)"
                    elif blue_score > red_score:
                        banner_text = "FULL TIME - BLUE (AI) WINS! (Press R)"
                    else:
                        banner_text = "FULL TIME - DRAW! (Press R)"
                else:
                    red_player.update_player(keys)
                    blue_ai.update_ai(ball)
                    ball.update()

                    handle_player_ball_collision(red_player, ball, kick_pressed=kick_pressed)
                    handle_player_ball_collision(blue_ai, ball, kick_pressed=False)

                    scorer = ball.check_goal()
                    if scorer == "RED":
                        red_score += 1
                        banner_text = "GOAL FOR RED (P1)!"
                        goal_pause_timer = 1.6
                    elif scorer == "BLUE":
                        blue_score += 1
                        banner_text = "GOAL FOR BLUE (AI)!"
                        goal_pause_timer = 1.6

        draw_pitch(screen)
        ball.draw(screen)
        red_player.draw(screen)
        blue_ai.draw(screen)
        draw_hud(screen, red_score, blue_score, time_left, banner_text)

        pygame.display.flip()


if __name__ == "__main__":
    main()