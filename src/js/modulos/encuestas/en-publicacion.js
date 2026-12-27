// Encuesta incluida dentro de una publicación.
import { $ } from "../../nucleo/dom.js";
import { db, doc, getDoc, runTransaction } from "../../nucleo/supabase/index.js";
import { communityState } from "../comunidad/comun.js";

// Inserta una encuesta en una publicación y guarda cada voto sin permitir más de uno por persona.
export async function mountPoll(postElement, suppliedPoll = null) {
  const postId = postElement.dataset.postId;
  if (!postId || postElement.dataset.pollLoaded) return;
  postElement.dataset.pollLoaded = "pending";
  try {
    let poll = suppliedPoll;
    if (!poll) {
      const snap = await getDoc(doc(db, "posts", postId));
      poll = snap.exists() ? snap.data().poll : null;
    }
    if (!poll || !Array.isArray(poll.options) || poll.options.length < 2) {
      postElement.dataset.pollLoaded = "no";
      return;
    }
    postElement.dataset.pollLoaded = "yes";
    const box = document.createElement("section");
    box.className = "post-poll";
    const title = document.createElement("h4");
    title.textContent = poll.question || "Encuesta";
    box.appendChild(title);
    const voters = poll.voters || {};
    const counts = Array.isArray(poll.votes)
      ? poll.votes
      : poll.options.map((_, index) => poll.votes?.[String(index)] || 0);
    const total = counts.reduce((sum, number) => sum + Number(number || 0), 0);
    poll.options.forEach((option, index) => {
      const voteButton = document.createElement("button");
      voteButton.type = "button";
      voteButton.className = "post-poll-option";
      const percent = total ? Math.round(((counts[index] || 0) * 100) / total) : 0;
      const label = document.createElement("span");
      label.textContent = option;
      const share = document.createElement("b");
      share.textContent = `${percent}%`;
      voteButton.append(label, share);
      voteButton.style.setProperty("--parte", `${percent}%`);
      const myVote = voters[communityState.activeUser?.uid];
      voteButton.disabled = myVote !== undefined;
      voteButton.classList.toggle("is-mine", myVote === index);
      voteButton.onclick = async () => {
        if (!communityState.activeUser) return alert("Inicia sesión para votar.");
        voteButton.disabled = true;
        try {
          await runTransaction(db, async (transaction) => {
            const ref = doc(db, "posts", postId);
            const fresh = await transaction.get(ref);
            if (!fresh.exists()) throw new Error("La publicación ya no existe.");
            const freshPoll = fresh.data().poll;
            const freshVoters = freshPoll.voters || {};
            if (freshVoters[communityState.activeUser.uid] !== undefined) return;
            freshVoters[communityState.activeUser.uid] = index;
            const freshVotes = freshPoll.options.map(
              (_, optionIndex) => Object.values(freshVoters).filter((value) => value === optionIndex).length,
            );
            transaction.update(ref, { poll: { ...freshPoll, voters: freshVoters, votes: freshVotes } });
          });
          postElement.dataset.pollLoaded = "";
          box.remove();
          mountPoll(postElement);
        } catch (error) {
          voteButton.disabled = false;
          alert(`No se pudo registrar el voto: ${error.message}`);
        }
      };
      box.appendChild(voteButton);
    });
    const totalLabel = document.createElement("small");
    totalLabel.textContent = `${total} votos`;
    box.appendChild(totalLabel);
    // Antes de las reacciones y los comentarios.
    const social = postElement.querySelector(".pb-social");
    if (social) social.before(box);
    else postElement.append(box);
  } catch (error) {
    postElement.dataset.pollLoaded = "";
    console.warn("No se pudo cargar encuesta", error);
  }
}

const postObserver = new MutationObserver((records) =>
  records.forEach((record) =>
    record.addedNodes.forEach((node) => {
      if (node.nodeType !== Node.ELEMENT_NODE) return;
      if (node.matches?.('.post[data-has-poll="true"]')) mountPoll(node);
      node.querySelectorAll?.('.post[data-has-poll="true"]').forEach(mountPoll);
    }),
  ),
);

export function iniciarEnPublicacion() {
  postObserver.observe($("postsContainer"), { childList: true, subtree: true });
  postObserver.observe($("profileUserPosts"), { childList: true, subtree: true });
}
