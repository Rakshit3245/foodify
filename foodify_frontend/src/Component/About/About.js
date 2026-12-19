import React, { useState, useEffect } from "react";
import "./About.css";

const About = ({ location }) => {
  const [activeQuestion, setActiveQuestion] = useState(null);

  useEffect(() => {
    // Check if location and location.state are defined
    if (location && location.state) {
      const questionIndex = location.state.questionIndex;
      setActiveQuestion(questionIndex || null);

      if (questionIndex) {
        const faqSection = document.getElementById("faq-section");
        if (faqSection) {
          faqSection.scrollIntoView({ behavior: "smooth" });
        }
      }
    }
  }, [location]);

  const handleQuestionClick = (questionIndex) => {
    setActiveQuestion((currentQuestion) =>
      currentQuestion === questionIndex ? null : questionIndex
    );
  };

  return (
    <div className="About_back">
      <div className="About">
        <img src="./itrm/join.png" alt="Foodify Logo" />
        <h1>Foodify Is New Startup Online Food Ordering System</h1>
        <h3>
          Be A part of Foodify's growth journey by ordering food and supporting us
        </h3>
      </div>

      <hr />

    <div className="faq_back">
      {/* <center> */}
      <div className="faq">
        <h1>Exploring Foodify: Common Queries</h1>

        <div className="faq_qustion">
          {[1, 2, 3, 4, 5].map((questionIndex) => (
            <div className="q-a" key={questionIndex}>
              <button
                type="button"
                className="q-wrapper"
                onClick={() => handleQuestionClick(questionIndex)}
                aria-expanded={activeQuestion === questionIndex}
                aria-controls={`faq-answer-${questionIndex}`}
              >
                <span className="faq-question-text">{getQuestionText(questionIndex)}</span>
                <img
                  src="./svg/down11.png"
                  style={{
                    transform: activeQuestion === questionIndex
                      ? "rotate(180deg)"
                      : "rotate(0)",
                    transition: "transform 0.3s ease",
                  }}
                  alt=""
                  aria-hidden="true"
                />
              </button>
              <p
                id={`faq-answer-${questionIndex}`}
                style={{
                  display: activeQuestion === questionIndex ? "block" : "none",
                }}
                aria-hidden={activeQuestion !== questionIndex}
              >
                {getAnswerText(questionIndex)}
              </p>
            </div>
          ))}
        </div>
      </div>
      </div>
    </div>
  );
};

const getQuestionText = (questionIndex) => {
  switch (questionIndex) {
    case 1:
      return "What is Foodify?";
    case 2:
      return "How does Foodify work?";
    case 3:
      return "Can I customize my orders?";
    case 4:
      return "How can I pay for my order?";
    case 5:
      return "Can I track my order?";
    default:
      return "";
  }
};

const getAnswerText = (questionIndex) => {
  switch (questionIndex) {
    case 1:
      return "Foodify is an online platform where customers can browse the available menu and place food orders.";
    case 2:
      return "Users can visit the Foodify website, browse through the list of foods, select their preferred dishes, and place an order online. The order is then delivered to their specified location.";
    case 3:
      return "Foodify currently lists the menu items and options shown on each item. Special instructions and item customization are not available yet.";
    case 4:
      return "You can pay with Cash on Delivery or use the card payment option when it is enabled at checkout.";
    case 5:
      return "Open My Orders to see the latest order status. The page refreshes status updates automatically, but live courier GPS tracking is not available.";
    default:
      return "";
  }
};

export default About;
