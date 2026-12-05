import {notes} from './trevi-notes.js';

function make(tag,className,text) {
  const node=document.createElement(tag);
  node.className=className;
  if(text)node.textContent=text;
  return node;
}

export class PartNote {
  constructor(container,onClose) {
    this.container=container;
    this.viewport=container.parentElement;
    this.element=make('section','part-note');
    this.element.id='trevi-part-note';
    this.element.hidden=true;
    this.heading=make('h2','note-mobile-heading');
    this.code=make('span','note-code');
    this.title=make('span','note-title');
    this.heading.append(this.code,this.title);
    this.close=make('button','note-close','×');
    this.close.type='button';
    this.close.setAttribute('aria-label','Close part note');
    this.close.addEventListener('click',onClose);
    this.body=make('p','note-body');
    const observation=make('p','note-observation');
    this.look=make('span','note-look');
    observation.append(make('span','note-look-label','Look for'),this.look);
    const footer=make('footer','note-footer');
    this.source=make('a','note-source');
    this.source.target='_blank';this.source.rel='noopener noreferrer';
    this.status=make('span','note-status','Out of view');
    this.status.hidden=true;
    footer.append(this.source,this.status);
    this.element.append(this.heading,this.close,this.body,observation,footer);
    this.container.append(this.element);
    document.addEventListener('keydown',event=>{
      if(event.key!=='Escape' || event.isComposing || this.element.hidden)return;
      event.preventDefault();
      onClose();
    });
  }

  hide() {
    this.element.hidden=true;
    this.selected=null;
    delete this.element.dataset.labelId;
  }

  show(label,docked,visible) {
    const card=this.element;
    if(this.docked!==docked){
      const focus=card.contains(document.activeElement)?document.activeElement:null;
      this.docked=docked;
      card.classList.toggle('is-docked',docked);
      if(docked)this.viewport.after(card);
      else this.container.append(card);
      if(focus)focus.focus({preventScroll:true});
    }
    if(label.id!==this.selected){
      const note=notes[label.id];
      this.selected=label.id;
      card.dataset.labelId=label.id;
      card.setAttribute('aria-label',label.en+' field note');
      card.style.setProperty('--tag-ink',label.color);
      this.code.textContent=label.code;
      this.title.textContent=label.en;
      this.body.textContent=note.body;
      this.look.textContent=note.look;
      this.source.textContent=note.sourceName;
      this.source.href=note.source;
      this.source.setAttribute('aria-label','Source: '+note.sourceName+' (opens in a new tab)');
    }
    this.status.hidden=visible;
    card.hidden=false;
  }
}
