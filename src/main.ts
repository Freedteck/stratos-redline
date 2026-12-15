import { StratosAudio } from "./audio";
import { syncAudioToggle } from "./audioToggle";
import { mountBoothMonitor } from "./boothMonitor";
import { StratosRedlineGame } from "./highwayGame";

if (new URLSearchParams(window.location.search).get("board") === "1") {
    document.body.dataset.view = "board";
    document.title = "LIVE ARENA LEADERBOARD · STRATOS REDLINE";
    mountBoothMonitor();
} else {
    const canvas = document.getElementById("gameCanvas") as HTMLCanvasElement;
    const cashOutBtn = document.getElementById("cashOutBtn") as HTMLButtonElement;
    const muteBtn = document.getElementById("muteBtn") as HTMLButtonElement;
    const restartBtn = document.getElementById("restartBtn") as HTMLButtonElement;
    const boothUI = {
        overlay: document.getElementById("gameOverlay") as HTMLElement,
        attractView: document.getElementById("attractView") as HTMLElement,
        countdownView: document.getElementById("countdownView") as HTMLElement,
        playingView: document.getElementById("playingView") as HTMLElement,
        gameoverView: document.getElementById("gameoverView") as HTMLElement,
        countdownLabel: document.getElementById("countdownLabel") as HTMLElement,
        leaderboardPanel: document.getElementById("leaderboardPanel") as HTMLElement,
        leaderboardList: document.getElementById("leaderboardList") as HTMLOListElement,
        leaderboardStatus: document.getElementById("leaderboardStatus") as HTMLElement,
        finalScore: document.getElementById("finalScore") as HTMLElement,
        unbankedLost: document.getElementById("unbankedLost") as HTMLElement,
        maxStreak: document.getElementById("maxStreak") as HTMLElement,
        hits: document.getElementById("hits") as HTMLElement,
        chokes: document.getElementById("chokes") as HTMLElement,
        cashOuts: document.getElementById("cashOuts") as HTMLElement,
        accuracy: document.getElementById("accuracy") as HTMLElement,
        archetypeTitle: document.getElementById("archetypeTitle") as HTMLElement,
        archetypeSubtitle: document.getElementById("archetypeSubtitle") as HTMLElement,
        cardPreview: document.getElementById("cardPreview") as HTMLCanvasElement,
        gameoverTimer: document.getElementById("gameoverTimer") as HTMLElement,
        tagEntry: document.querySelector(".tag-entry") as HTMLElement,
        tagInput: document.getElementById("tagInput") as HTMLInputElement,
        startNameInput: document.getElementById("startNameInput") as HTMLInputElement,
        startBtn: document.getElementById("startBtn") as HTMLButtonElement,
        vehicleCarBtn: document.getElementById("vehicleCarBtn") as HTMLButtonElement | null,
        vehicleBikeBtn: document.getElementById("vehicleBikeBtn") as HTMLButtonElement | null,
        empLegendText: document.getElementById("empLegendText") as HTMLElement | null,
        resultVehicleBadge: document.getElementById("resultVehicleBadge") as HTMLElement | null,
        laneLeftBtn: document.getElementById("laneLeftBtn") as HTMLButtonElement,
        laneRightBtn: document.getElementById("laneRightBtn") as HTMLButtonElement,
        saveScoreBtn: document.getElementById("saveScoreBtn") as HTMLButtonElement,
        playAgainBtn: document.getElementById("playAgainBtn") as HTMLButtonElement,
        newRacerBtn: document.getElementById("newRacerBtn") as HTMLButtonElement,
        downloadCardBtn: document.getElementById("downloadCardBtn") as HTMLButtonElement,
        shareCardBtn: document.getElementById("shareCardBtn") as HTMLButtonElement,
        shareStatus: document.getElementById("shareStatus") as HTMLElement,
        resetBoardBtn: document.getElementById("resetBoardBtn") as HTMLButtonElement,
        mobileBoardBtn: document.getElementById("mobileBoardBtn") as HTMLButtonElement | null,
        closeBoardBtn: document.getElementById("closeBoardBtn") as HTMLButtonElement | null,
    };

    const audio = new StratosAudio();
    const game = new StratosRedlineGame(canvas, cashOutBtn, audio, boothUI);

    const updateMuteButton = () => {
        syncAudioToggle(muteBtn, audio.isMuted(), audio.isSuspended());
    };

    audio.onStateChange(() => {
        updateMuteButton();
    });

    muteBtn.addEventListener("click", () => {
        if (!audio.isMuted() && audio.isSuspended()) {
            audio.unlock();
            if (game.phase === "attract" || game.phase === "gameover") {
                audio.startMenuMusic();
            }
            updateMuteButton();
            return;
        }
        const nextMuted = !audio.isMuted();
        audio.setMuted(nextMuted);
        updateMuteButton();
    });

    updateMuteButton();

    restartBtn.addEventListener("click", () => {
        game.restart();
    });

    game.start();
}
